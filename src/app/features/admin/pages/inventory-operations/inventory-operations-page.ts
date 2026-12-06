import { DatePipe, DecimalPipe, JsonPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, Observable } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import { InventoryWorkflowApiService } from '../../../../core/data-access/inventory-workflow-api.service';
import { PosApiService } from '../../../../core/data-access/pos-api.service';
import { RawMaterialApiService } from '../../../../core/data-access/raw-material-api.service';
import { VendorApiService } from '../../../../core/data-access/vendor-api.service';
import {
  CycleCountSchedule,
  CycleCountTask,
  FulfillmentOrder,
  InventoryTransferOrder,
  PurchaseOrder,
  QualityInspection,
  RecallTarget,
  SupplierReturn,
} from '../../domain/models/inventory-workflow.models';
import { InventoryItemOption, InventoryLocation, InventoryWarehouse } from '../../domain/models/inventory.models';
import { RawMaterial } from '../../domain/models/raw-material.models';
import { Vendor } from '../../domain/models/vendor.models';
import { Product } from '../../../../shared/models/product.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

type WorkflowSection = 'purchase-orders' | 'supplier-returns' | 'cycle-count' | 'recall' | 'fulfillment' | 'quality-control' | 'transfer-orders';
type ItemType = 'product' | 'raw-material';

const sectionTitles: Record<WorkflowSection, string> = {
  'purchase-orders': 'Pengadaan & Purchase Order',
  'supplier-returns': 'Retur Supplier & Klaim',
  'cycle-count': 'Jadwal Cycle Count',
  recall: 'Pelacakan Lot / Serial & Recall',
  fulfillment: 'Picking, Packing & Pengiriman',
  'quality-control': 'Quality Control & Karantina',
  'transfer-orders': 'Transfer Antar-Gudang',
};

const today = (): string => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    JsonPipe,
    UiAdminShell,
    UiButton,
    UiFormField,
    UiPagination,
  ],
  selector: 'app-inventory-operations-page',
  styleUrl: './inventory-operations-page.scss',
  templateUrl: './inventory-operations-page.html',
})
export class InventoryOperationsPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly workflows = inject(InventoryWorkflowApiService);
  private readonly inventory = inject(InventoryApiService);
  private readonly productsApi = inject(PosApiService);
  private readonly rawMaterialsApi = inject(RawMaterialApiService);
  private readonly vendorsApi = inject(VendorApiService);

  protected readonly section = signal<WorkflowSection>('purchase-orders');
  protected readonly title = computed(() => sectionTitles[this.section()]);
  protected readonly page = signal(1);
  protected readonly pageSize = 20;
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly vendors = signal<Vendor[]>([]);
  protected readonly warehouses = signal<InventoryWarehouse[]>([]);
  protected readonly locations = signal<Array<InventoryLocation & { warehouseName: string }>>([]);
  protected readonly products = signal<Product[]>([]);
  protected readonly rawMaterials = signal<RawMaterial[]>([]);
  protected readonly productPage = signal(1);
  protected readonly productTotal = signal(0);
  protected readonly rawMaterialPage = signal(1);
  protected readonly rawMaterialTotal = signal(0);
  protected readonly itemPageSize = 100;
  protected readonly itemType = signal<ItemType>('raw-material');
  protected readonly itemOptions = computed<InventoryItemOption[]>(() =>
    this.itemType() === 'product'
      ? this.products().map((item) => ({
          id: item.id, sku: item.sku, name: item.name, unit: item.unit, stock: item.stock,
          trackingMode: item.trackingMode,
        }))
      : this.rawMaterials().map((item) => ({
          id: item.id, sku: item.sku, name: item.name, unit: item.unit, stock: item.stock,
          trackingMode: item.trackingMode,
        })),
  );
  protected readonly itemPage = computed(() =>
    this.itemType() === 'product' ? this.productPage() : this.rawMaterialPage(),
  );
  protected readonly itemTotal = computed(() =>
    this.itemType() === 'product' ? this.productTotal() : this.rawMaterialTotal(),
  );
  protected readonly itemPageCount = computed(() => Math.max(1, Math.ceil(this.itemTotal() / this.itemPageSize)));
  protected readonly purchaseOrders = signal<PurchaseOrder[]>([]);
  protected readonly receiptLines = signal<Record<string, {
    quantity: string;
    lotNumber: string;
    expiryDate: string;
    serialNumbers: string;
  }>>({});
  protected readonly landedCosts = signal<Record<string, string>>({});
  protected readonly supplierReturns = signal<SupplierReturn[]>([]);
  protected readonly schedules = signal<CycleCountSchedule[]>([]);
  protected readonly tasks = signal<CycleCountTask[]>([]);
  protected readonly recallTargets = signal<RecallTarget[]>([]);
  protected readonly recallSearch = signal('');
  protected readonly fulfillmentOrders = signal<FulfillmentOrder[]>([]);
  protected readonly eligibleSales = signal<Array<{
    id: string;
    total: number | string;
    createdAt: string;
    items: Array<{ productName: string; quantity: number }>;
  }>>([]);
  protected readonly eligibleSalesPage = signal(1);
  protected readonly eligibleSalesTotal = signal(0);
  protected readonly traceResult = signal<unknown>(null);
  protected readonly qualityInspections = signal<QualityInspection[]>([]);
  protected readonly transferOrders = signal<InventoryTransferOrder[]>([]);
  protected readonly qualityNotes = signal<Record<string, string>>({});
  protected readonly transferDraft = signal({
    sourceLocationId: '',
    destinationLocationId: '',
    itemType: 'product' as ItemType,
    itemId: '',
    quantity: '',
    serialNumbers: '',
    notes: '',
  });

  protected readonly purchaseDraft = signal({
    vendorId: '', warehouseId: '', itemType: 'raw-material' as ItemType, itemId: '',
    quantity: '', unitCost: '', expectedDate: today(),
  });
  protected readonly returnDraft = signal({
    vendorId: '', itemType: 'raw-material' as ItemType, itemId: '', quantity: '', reason: '', resolutionNote: '',
  });
  protected readonly scheduleDraft = signal({
    locationId: '', name: '', frequencyDays: 30, nextDueDate: today(),
  });
  protected readonly countDraft = signal({
    taskId: '', itemType: 'product' as ItemType, itemId: '', countedQuantity: 0,
    countDate: today(), notes: '', lotNumber: '', expiryDate: '', serialNumbers: '',
  });
  protected readonly countLines = signal<Array<{
    itemType: ItemType; itemId: string; itemName: string; countedQuantity: number;
    lotNumber?: string; expiryDate?: string; serialNumbers?: string[];
  }>>([]);
  protected readonly recallReason = signal('');
  protected readonly fulfillmentDraft = signal({
    saleId: '', fulfillmentType: 'delivery',
    recipientName: '', deliveryAddress: '', pickupLocation: '', carrier: '', trackingNumber: '',
  });

  protected readonly sections: Array<{ id: WorkflowSection; label: string }> = [
    { id: 'purchase-orders', label: 'Pengadaan / PO' },
    { id: 'supplier-returns', label: 'Retur Supplier' },
    { id: 'cycle-count', label: 'Cycle Count' },
    { id: 'recall', label: 'Lot / Serial & Recall' },
    { id: 'fulfillment', label: 'Picking / Pengiriman' },
    { id: 'quality-control', label: 'QC / Karantina' },
    { id: 'transfer-orders', label: 'Transfer Gudang' },
  ];

  ngOnInit(): void {
    const requestedSection = this.route.snapshot.paramMap.get('section') as WorkflowSection | null;
    this.section.set(requestedSection && requestedSection in sectionTitles ? requestedSection : 'purchase-orders');
    this.itemType.set(this.section() === 'purchase-orders'
      ? this.purchaseDraft().itemType
      : this.section() === 'supplier-returns'
        ? this.returnDraft().itemType
        : this.countDraft().itemType);
    this.loadReferenceData();
    this.load();
  }

  protected pageCount(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize));
  }

  protected setPage(page: number): void {
    if (page < 1 || page > this.pageCount() || page === this.page()) return;
    this.page.set(page);
    this.load();
  }

  protected setItemPage(page: number): void {
    if (page < 1 || page > this.itemPageCount() || page === this.itemPage()) return;
    if (this.itemType() === 'product') this.productPage.set(page);
    else this.rawMaterialPage.set(page);
    this.loadItemOptions(this.itemType(), page);
  }

  protected setEligibleSalesPage(page: number): void {
    const pageCount = Math.max(1, Math.ceil(this.eligibleSalesTotal() / this.pageSize));
    if (page < 1 || page > pageCount || page === this.eligibleSalesPage()) return;
    this.eligibleSalesPage.set(page);
    this.workflows.getEligibleFulfillmentSales({ page, limit: this.pageSize })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => this.eligibleSales.set(result.data),
        error: (error: unknown) => this.fail(error, 'Transaksi yang siap fulfillment gagal dimuat.'),
      });
  }

  protected eligibleSalesPageCount(): number {
    return Math.max(1, Math.ceil(this.eligibleSalesTotal() / this.pageSize));
  }

  protected setSection(section: WorkflowSection): void {
    this.page.set(1);
    this.section.set(section);
    const itemType = section === 'purchase-orders'
      ? this.purchaseDraft().itemType
      : section === 'supplier-returns'
        ? this.returnDraft().itemType
        : section === 'transfer-orders'
          ? this.transferDraft().itemType
          : this.countDraft().itemType;
    this.itemType.set(itemType);
    this.loadItemOptions(itemType, itemType === 'product' ? this.productPage() : this.rawMaterialPage());
    this.traceResult.set(null);
    void this.router.navigate(['/admin/inventory-operations', section]);
    this.load();
  }

  protected updatePurchase(key: keyof ReturnType<typeof this.purchaseDraft>, value: string): void {
    this.purchaseDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected updateReturn(key: keyof ReturnType<typeof this.returnDraft>, value: string): void {
    this.returnDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected updateSchedule(key: keyof ReturnType<typeof this.scheduleDraft>, value: string | number): void {
    this.scheduleDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected updateCount(key: keyof ReturnType<typeof this.countDraft>, value: string | number): void {
    this.countDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected updateFulfillment(key: keyof ReturnType<typeof this.fulfillmentDraft>, value: string): void {
    this.fulfillmentDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected updateTransfer(key: keyof ReturnType<typeof this.transferDraft>, value: string): void {
    this.transferDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected updateWorkflowNote(id: string, value: string): void {
    this.qualityNotes.update((notes) => ({ ...notes, [id]: value }));
  }

  protected transferLocations(): Array<InventoryLocation & { warehouseName: string }> {
    return this.locations().filter((location) =>
      location.locationType === 'storage' || location.locationType === 'bin',
    );
  }

  protected setTransferItemType(value: ItemType): void {
    this.itemType.set(value);
    this.productPage.set(1);
    this.rawMaterialPage.set(1);
    this.transferDraft.update((draft) => ({ ...draft, itemType: value, itemId: '', serialNumbers: '' }));
    this.loadItemOptions(value, 1);
  }

  protected setLandedCost(orderId: string, value: string): void {
    this.landedCosts.update((costs) => ({ ...costs, [orderId]: value }));
  }

  protected setReturnItemType(value: ItemType): void {
    this.itemType.set(value);
    this.productPage.set(1);
    this.rawMaterialPage.set(1);
    this.returnDraft.update((draft) => ({ ...draft, itemType: value, itemId: '' }));
    this.loadItemOptions(value, 1);
  }

  protected setPurchaseItemType(value: ItemType): void {
    this.itemType.set(value);
    this.productPage.set(1);
    this.rawMaterialPage.set(1);
    this.purchaseDraft.update((draft) => ({ ...draft, itemType: value, itemId: '' }));
    this.loadItemOptions(value, 1);
  }

  protected setCountItemType(value: ItemType): void {
    this.itemType.set(value);
    this.productPage.set(1);
    this.rawMaterialPage.set(1);
    this.countDraft.update((draft) => ({ ...draft, itemType: value, itemId: '' }));
    this.loadItemOptions(value, 1);
  }

  protected createPurchaseOrder(): void {
    const draft = this.purchaseDraft();
    if (!draft.vendorId || !draft.warehouseId || !draft.itemId || !draft.quantity || !draft.unitCost) {
      this.errorMessage.set('Lengkapi vendor, gudang, barang, jumlah, dan biaya.');
      return;
    }
    this.run(this.workflows.createPurchaseOrder({
      vendorId: draft.vendorId,
      warehouseId: draft.warehouseId,
      expectedDate: draft.expectedDate || undefined,
      items: [{
        itemType: draft.itemType,
        itemId: draft.itemId,
        orderedQuantity: draft.quantity,
        unitCost: draft.unitCost,
      }],
    }), 'Purchase order berhasil dibuat.');
  }

  protected orderPurchaseOrder(order: PurchaseOrder): void {
    this.run(this.workflows.orderPurchaseOrder(order.id), 'Purchase order berhasil dikirim ke status dipesan.');
  }

  protected cancelPurchaseOrder(order: PurchaseOrder): void {
    this.run(this.workflows.cancelPurchaseOrder(order.id), 'Purchase order dibatalkan.');
  }

  protected setReceiptLine(
    lineId: string,
    key: 'quantity' | 'lotNumber' | 'expiryDate' | 'serialNumbers',
    value: string,
  ): void {
    this.receiptLines.update((lines) => {
      const current = lines[lineId] ?? {
        quantity: '',
        lotNumber: '',
        expiryDate: '',
        serialNumbers: '',
      };
      return { ...lines, [lineId]: { ...current, [key]: value } };
    });
  }

  protected receiveTrackingMode(line: PurchaseOrder['items'][number]): string {
    return line.product?.trackingMode || line.rawMaterial?.trackingMode || 'none';
  }

  protected remainingQuantity(line: PurchaseOrder['items'][number]): number {
    return Math.max(0, Number(line.orderedQuantity) - Number(line.receivedQuantity));
  }

  protected receivePurchaseOrder(order: PurchaseOrder): void {
    const lines = order.items
      .map((line) => {
        const draft = this.receiptLines()[line.id];
        const quantity = draft?.quantity.trim() ?? '';
        const trackingMode = this.receiveTrackingMode(line);
        const serialNumbers = draft?.serialNumbers.split(',').map((serial) => serial.trim()).filter(Boolean) ?? [];
        return {
          line,
          quantity,
          trackingMode,
          receipt: {
            purchaseOrderLineId: line.id,
            quantity,
            ...(draft?.lotNumber.trim() ? { lotNumber: draft.lotNumber.trim() } : {}),
            ...(draft?.expiryDate ? { expiryDate: draft.expiryDate } : {}),
            ...(serialNumbers.length ? { serialNumbers } : {}),
          },
        };
      })
      .filter((line) => Number(line.quantity) > 0);
    if (!lines.length) {
      this.errorMessage.set('Masukkan jumlah penerimaan pada minimal satu baris PO.');
      return;
    }
    for (const { line, quantity, trackingMode, receipt } of lines) {
      const serialNumbers = receipt.serialNumbers ?? [];
      if (Number(quantity) > Number(line.orderedQuantity) - Number(line.receivedQuantity) + 0.000001) {
        this.errorMessage.set('Jumlah penerimaan melebihi sisa jumlah pada PO.');
        return;
      }
      if (trackingMode === 'batch_expiry' && (!receipt.lotNumber || !receipt.expiryDate)) {
        this.errorMessage.set('Nomor lot dan tanggal kedaluwarsa wajib untuk barang batch.');
        return;
      }
      if (trackingMode === 'serial_number' &&
          (Number(quantity) !== Math.floor(Number(quantity)) || serialNumbers.length !== Number(quantity))) {
        this.errorMessage.set('Masukkan satu nomor serial unik untuk setiap unit yang diterima.');
        return;
      }
      if (trackingMode === 'serial_number' &&
          new Set(serialNumbers).size !== serialNumbers.length) {
        this.errorMessage.set('Nomor serial dalam satu penerimaan harus unik.');
        return;
      }
    }
    this.run(this.workflows.receivePurchaseOrder(order.id, {
      landedCostAmount: this.landedCosts()[order.id] || '0',
      lines: lines.map((line) => line.receipt),
    }), 'Penerimaan PO masuk ke karantina QC dan landed cost dialokasikan berdasarkan nilai.', () => {
      const current = { ...this.receiptLines() };
      for (const { line } of lines) delete current[line.id];
      this.receiptLines.set(current);
      this.setLandedCost(order.id, '0');
    });
  }

  protected createTransferOrder(): void {
    const draft = this.transferDraft();
    const source = this.transferLocations().find((location) => location.id === draft.sourceLocationId);
    const destination = this.transferLocations().find((location) => location.id === draft.destinationLocationId);
    if (!source || !destination || source.warehouseId === destination.warehouseId ||
        !draft.itemId || !draft.quantity) {
      this.errorMessage.set('Pilih lokasi aktif di dua gudang berbeda, barang, dan jumlah transfer.');
      return;
    }
    const item = this.itemOptions().find((option) => option.id === draft.itemId);
    const serialNumbers = draft.serialNumbers.split(/[,\n]/).map((value) => value.trim()).filter(Boolean);
    if (item?.trackingMode === 'serial_number' &&
        (Number(draft.quantity) % 1 !== 0 || serialNumbers.length !== Number(draft.quantity))) {
      this.errorMessage.set('Nomor seri harus dipilih satu untuk setiap unit barang serial.');
      return;
    }
    this.run(this.workflows.createTransferOrder({
      sourceLocationId: source.id,
      destinationLocationId: destination.id,
      notes: draft.notes.trim() || undefined,
      items: [{
        itemType: draft.itemType,
        itemId: draft.itemId,
        quantity: draft.quantity,
        ...(serialNumbers.length ? { serialNumbers } : {}),
      }],
    }), 'Transfer order menunggu persetujuan pengguna lain.');
  }

  protected decideTransfer(order: InventoryTransferOrder, decision: 'approved' | 'rejected'): void {
    const note = this.qualityNotes()[order.id]?.trim() ?? '';
    if (decision === 'rejected' && note.length < 3) {
      this.errorMessage.set('Alasan penolakan transfer minimal 3 karakter.');
      return;
    }
    const request = decision === 'approved'
      ? this.workflows.approveTransferOrder(order.id, note || undefined)
      : this.workflows.rejectTransferOrder(order.id, note);
    this.run(request, decision === 'approved' ? 'Transfer order disetujui.' : 'Transfer order ditolak.');
  }

  protected dispatchTransfer(order: InventoryTransferOrder): void {
    this.run(this.workflows.dispatchTransferOrder(order.id), 'Barang dikirim ke lokasi transit.');
  }

  protected receiveTransfer(order: InventoryTransferOrder): void {
    this.run(this.workflows.receiveTransferOrder(order.id), 'Barang diterima di gudang tujuan.');
  }

  protected decideQuality(line: QualityInspection['items'][number], status: 'accepted' | 'rejected'): void {
    const note = this.qualityNotes()[line.id]?.trim() ?? '';
    if (status === 'rejected' && note.length < 3) {
      this.errorMessage.set('Alasan penolakan QC minimal 3 karakter.');
      return;
    }
    this.run(this.workflows.decideQualityLine(line.id, status, note || undefined),
      status === 'accepted' ? 'QC lulus; stok dipindahkan ke storage.' : 'QC ditolak; stok tetap di karantina.');
  }

  protected createSupplierReturn(): void {
    const draft = this.returnDraft();
    if (!draft.vendorId || !draft.itemId || !draft.quantity || !draft.reason.trim()) {
      this.errorMessage.set('Lengkapi vendor, barang, jumlah, dan alasan retur.');
      return;
    }
    this.run(this.workflows.createSupplierReturn({
      vendorId: draft.vendorId,
      reason: draft.reason.trim(),
      items: [{ itemType: draft.itemType, itemId: draft.itemId, quantity: draft.quantity }],
    }), 'Klaim retur supplier berhasil dicatat.');
  }

  protected transitionSupplierReturn(record: SupplierReturn, status: string): void {
    const resolutionNote = this.returnDraft().resolutionNote.trim();
    if (['accepted', 'rejected', 'credited'].includes(status) && resolutionNote.trim().length < 3) {
      this.errorMessage.set('Catatan penyelesaian minimal 3 karakter diperlukan.');
      return;
    }
    this.run(this.workflows.updateSupplierReturnStatus(
      record.id,
      status,
      ['accepted', 'rejected', 'credited'].includes(status) ? resolutionNote : undefined,
    ), 'Status retur supplier diperbarui.');
  }

  protected createSchedule(): void {
    const draft = this.scheduleDraft();
    if (!draft.locationId || !draft.name.trim()) {
      this.errorMessage.set('Pilih lokasi dan isi nama jadwal cycle count.');
      return;
    }
    this.run(this.workflows.createCycleCountSchedule({
      ...draft,
      name: draft.name.trim(),
    }), 'Jadwal cycle count berhasil dibuat.');
  }

  protected generateTask(schedule: CycleCountSchedule): void {
    this.run(this.workflows.generateCycleCountTask(schedule.id), 'Tugas cycle count berhasil dibuat.');
  }

  protected toggleSchedule(schedule: CycleCountSchedule): void {
    this.run(this.workflows.setCycleCountScheduleActive(schedule.id, !schedule.active), 'Jadwal cycle count diperbarui.');
  }

  protected startTask(task: CycleCountTask): void {
    this.run(this.workflows.startCycleCountTask(task.id), 'Tugas dimulai. Tambahkan hasil hitung untuk membuat stock opname.');
    this.countDraft.update((draft) => ({ ...draft, taskId: task.id }));
    this.countLines.set([]);
  }

  protected addCountLine(): void {
    const draft = this.countDraft();
    const item = this.itemOptions().find((option) => option.id === draft.itemId);
    if (!draft.itemId || !item || draft.countedQuantity < 0 ||
        this.countLines().some((line) => line.itemType === draft.itemType && line.itemId === draft.itemId)) {
      this.errorMessage.set('Pilih barang yang belum ada di daftar dan masukkan jumlah hitung yang valid.');
      return;
    }
    const serialNumbers = draft.serialNumbers.split(',').map((serial) => serial.trim()).filter(Boolean);
    if (item.trackingMode === 'serial_number' &&
        (!Number.isInteger(draft.countedQuantity) || serialNumbers.length !== draft.countedQuantity ||
         new Set(serialNumbers).size !== serialNumbers.length)) {
      this.errorMessage.set('Masukkan nomor serial unik satu per unit hasil hitung.');
      return;
    }
    if (item.trackingMode === 'batch_expiry' && (!draft.lotNumber.trim() || !draft.expiryDate)) {
      this.errorMessage.set('Nomor lot dan tanggal kedaluwarsa wajib untuk hasil hitung barang batch.');
      return;
    }
    this.countLines.update((lines) => [...lines, {
      itemType: draft.itemType,
      itemId: item.id,
      itemName: item.name,
      countedQuantity: Number(draft.countedQuantity),
      ...(draft.lotNumber.trim() ? { lotNumber: draft.lotNumber.trim() } : {}),
      ...(draft.expiryDate ? { expiryDate: draft.expiryDate } : {}),
      ...(serialNumbers.length ? { serialNumbers } : {}),
    }]);
    this.countDraft.update((current) => ({
      ...current,
      itemId: '',
      lotNumber: '',
      expiryDate: '',
      serialNumbers: '',
    }));
    this.errorMessage.set('');
  }

  protected countTrackingMode(): string {
    return this.itemOptions().find((item) => item.id === this.countDraft().itemId)?.trackingMode ?? 'none';
  }

  protected removeCountLine(itemId: string): void {
    this.countLines.update((lines) => lines.filter((line) => line.itemId !== itemId));
  }

  protected submitCount(): void {
    const draft = this.countDraft();
    const task = this.tasks().find((candidate) => candidate.id === draft.taskId);
    if (!task || !this.countLines().length) {
      this.errorMessage.set('Pilih tugas berjalan dan tambahkan minimal satu barang hasil hitung.');
      return;
    }
    this.run(this.inventory.createStocktake({
      locationId: task.locationId,
      cycleCountTaskId: task.id,
      countDate: draft.countDate,
      notes: draft.notes,
      lines: this.countLines().map((line) => ({
        itemType: line.itemType,
        itemId: line.itemId,
        countedQuantity: line.countedQuantity,
        ...(line.serialNumbers ? { serialNumbers: line.serialNumbers } : {}),
        ...(line.lotNumber ? { lotNumber: line.lotNumber } : {}),
        ...(line.expiryDate ? { expiryDate: line.expiryDate } : {}),
      })),
    }), 'Stock opname dibuat dan menunggu persetujuan untuk posting.');
    this.countDraft.update((current) => ({ ...current, taskId: '' }));
    this.countLines.set([]);
  }

  protected holdRecallTarget(target: RecallTarget, action: 'hold' | 'release'): void {
    const reason = this.recallReason().trim();
    if (!reason) {
      this.errorMessage.set('Alasan hold atau release wajib diisi.');
      return;
    }
    this.run(this.workflows.setRecallHold(target, action, reason), action === 'hold'
      ? 'Stok ditahan dari penjualan dan transfer.'
      : 'Penahanan stok dilepas.');
  }

  protected searchRecall(): void {
    this.page.set(1);
    this.load();
  }

  protected traceTarget(target: RecallTarget): void {
    this.workflows.traceRecallTarget(target).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.traceResult.set(result);
        this.errorMessage.set('');
      },
      error: (error: unknown) => this.fail(error, 'Riwayat lot atau serial gagal dimuat.'),
    });
  }

  protected createFulfillmentOrder(): void {
    const draft = this.fulfillmentDraft();
    if (!draft.saleId || (draft.fulfillmentType === 'delivery' && (!draft.recipientName.trim() || !draft.deliveryAddress.trim())) ||
        (draft.fulfillmentType === 'pickup' && !draft.pickupLocation.trim())) {
      this.errorMessage.set('Pilih transaksi dan lengkapi tujuan pickup atau detail penerima/alamat.');
      return;
    }
    this.run(this.workflows.createFulfillmentOrder({
      saleId: draft.saleId,
      fulfillmentType: draft.fulfillmentType as 'pickup' | 'delivery',
      ...(draft.fulfillmentType === 'pickup'
        ? { pickupLocation: draft.pickupLocation.trim() }
        : { recipientName: draft.recipientName.trim(), deliveryAddress: draft.deliveryAddress.trim() }),
    }), 'Pesanan fulfillment berhasil dibuat.');
  }

  protected transitionFulfillment(order: FulfillmentOrder): void {
    const next: Record<FulfillmentOrder['status'], string | null> = order.fulfillmentType === 'pickup'
      ? {
          pending: 'picking', picking: 'packed', packed: 'ready', ready: 'collected',
          shipped: null, delivered: null, collected: null, cancelled: null,
        }
      : {
          pending: 'picking', picking: 'packed', packed: 'shipped', shipped: 'delivered',
          delivered: null, ready: null, collected: null, cancelled: null,
        };
    const status = next[order.status];
    if (!status) return;
    const draft = this.fulfillmentDraft();
    if (status === 'shipped' && order.fulfillmentType === 'delivery' && (!draft.carrier.trim() || !draft.trackingNumber.trim())) {
      this.errorMessage.set('Isi kurir dan nomor resi sebelum menandai pesanan dikirim.');
      return;
    }
    this.run(this.workflows.updateFulfillmentStatus(order.id, {
      status,
      ...(status === 'shipped' ? { carrier: draft.carrier.trim(), trackingNumber: draft.trackingNumber.trim() } : {}),
    }), `Status fulfillment berubah menjadi ${status}.`);
  }

  protected cancelFulfillment(order: FulfillmentOrder): void {
    this.run(this.workflows.cancelFulfillmentOrder(order.id), 'Pesanan fulfillment dibatalkan.');
  }

  protected fulfillmentNextStatus(order: FulfillmentOrder): string {
    const labels: Record<FulfillmentOrder['status'], string> = {
      pending: 'Mulai picking',
      picking: 'Tandai packed',
      packed: order.fulfillmentType === 'pickup' ? 'Siap diambil' : 'Kirim',
      ready: 'Tandai diambil',
      shipped: 'Tandai diterima',
      delivered: 'Selesai',
      collected: 'Selesai',
      cancelled: 'Dibatalkan',
    };
    return labels[order.status];
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  protected dismissError(): void {
    this.errorMessage.set('');
  }

  protected dismissSuccess(): void {
    this.successMessage.set('');
  }

  private loadReferenceData(): void {
    this.productPage.set(1);
    this.rawMaterialPage.set(1);
    forkJoin({
      vendors: this.vendorsApi.getVendors({ page: 1, limit: 100, activeOnly: true }),
      materials: this.rawMaterialsApi.getRawMaterials({ page: 1, limit: 100, activeOnly: true }),
      products: this.productsApi.getProducts({ page: 1, limit: 100 }),
      warehouses: this.inventory.getWarehouses(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ vendors, materials, products, warehouses }) => {
        this.vendors.set(vendors.data.filter((vendor) => vendor.active));
        this.rawMaterials.set(materials.data.filter((material) => material.active));
        this.rawMaterialTotal.set(materials.pagination.total);
        this.products.set(products.data);
        this.productTotal.set(products.pagination.total);
        this.warehouses.set(warehouses);
        this.locations.set(warehouses.flatMap((warehouse) =>
          warehouse.locations.map((location) => ({ ...location, warehouseName: warehouse.name })),
        ));
        if (!this.purchaseDraft().vendorId && this.vendors().length) {
          this.purchaseDraft.update((draft) => ({ ...draft, vendorId: this.vendors()[0].id }));
          this.returnDraft.update((draft) => ({ ...draft, vendorId: this.vendors()[0].id }));
        }
        if (!this.purchaseDraft().warehouseId && warehouses.length) {
          this.purchaseDraft.update((draft) => ({ ...draft, warehouseId: warehouses[0].id }));
        }
        if (!this.scheduleDraft().locationId && this.locations().length) {
          this.scheduleDraft.update((draft) => ({ ...draft, locationId: this.locations()[0].id }));
        }
      },
      error: (error: unknown) => this.fail(error, 'Data referensi inventory gagal dimuat.'),
    });
  }

  private loadItemOptions(type: ItemType, page: number): void {
    if (type === 'product') {
      this.productsApi.getProducts({ page, limit: this.itemPageSize })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (result) => {
            this.products.set(result.data);
            this.productTotal.set(result.pagination.total);
          },
          error: (error: unknown) => this.fail(error, 'Daftar produk gagal dimuat.'),
        });
    } else {
      this.rawMaterialsApi.getRawMaterials({ page, limit: this.itemPageSize, activeOnly: true })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (result) => {
          this.rawMaterials.set(result.data.filter((item) => item.active));
          this.rawMaterialTotal.set(result.pagination.total);
          },
          error: (error: unknown) => this.fail(error, 'Daftar bahan baku gagal dimuat.'),
        });
    }
  }

  protected load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    const query = { page: this.page(), limit: this.pageSize };
    let request: Observable<{ data: unknown[]; pagination: { total: number } }>;
    switch (this.section()) {
      case 'purchase-orders':
        request = this.workflows.getPurchaseOrders(query);
        break;
      case 'supplier-returns':
        request = this.workflows.getSupplierReturns(query);
        break;
      case 'cycle-count':
        forkJoin({
          schedules: this.workflows.getCycleCountSchedules(query),
          tasks: this.workflows.getCycleCountTasks(query),
        }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: ({ schedules, tasks }) => {
            this.schedules.set(schedules.data);
            this.tasks.set(tasks.data);
            this.total.set(Math.max(schedules.pagination.total, tasks.pagination.total));
            this.loading.set(false);
          },
          error: (error: unknown) => this.fail(error, 'Jadwal cycle count gagal dimuat.'),
        });
        return;
      case 'recall':
        this.workflows.getRecallTargets({
          ...query,
          type: 'all',
          search: this.recallSearch().trim(),
        }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => {
            this.recallTargets.set(result.data);
            this.total.set(result.pagination.total);
            this.loading.set(false);
          },
          error: (error: unknown) => this.fail(error, 'Daftar lot dan serial gagal dimuat.'),
        });
        return;
      case 'fulfillment':
        forkJoin({
          orders: this.workflows.getFulfillmentOrders(query),
          sales: this.workflows.getEligibleFulfillmentSales({
            page: this.eligibleSalesPage(),
            limit: this.pageSize,
          }),
        }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: ({ orders, sales }) => {
            this.fulfillmentOrders.set(orders.data);
            this.eligibleSales.set(sales.data);
            this.eligibleSalesTotal.set(sales.pagination.total);
            this.total.set(orders.pagination.total);
            this.loading.set(false);
          },
          error: (error: unknown) => this.fail(error, 'Daftar fulfillment gagal dimuat.'),
        });
        return;
      case 'quality-control':
        request = this.workflows.getQualityInspections(query);
        break;
      case 'transfer-orders':
        request = this.workflows.getTransferOrders(query);
        break;
    }
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (this.section() === 'purchase-orders') this.purchaseOrders.set(result.data as PurchaseOrder[]);
        else this.supplierReturns.set(result.data as SupplierReturn[]);
        if (this.section() === 'quality-control') this.qualityInspections.set(result.data as QualityInspection[]);
        if (this.section() === 'transfer-orders') this.transferOrders.set(result.data as InventoryTransferOrder[]);
        this.total.set(result.pagination.total);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Data workflow inventory gagal dimuat.'),
    });
  }

  private run<T>(request: Observable<T>, success: string, afterSuccess?: () => void): void {
    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set(success);
        afterSuccess?.();
        this.loadReferenceData();
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.fail(error, 'Perubahan workflow gagal disimpan.');
      },
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.loading.set(false);
    this.saving.set(false);
  }
}
