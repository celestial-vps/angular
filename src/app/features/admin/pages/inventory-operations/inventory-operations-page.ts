import { DatePipe, DecimalPipe, JsonPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom, forkJoin, fromEvent, map, Observable, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import { SavedViewConfiguration } from '../../../../core/data-access/saved-views-api.service';
import { SavedViewsBar } from '../../../../shared/ui/saved-views/saved-views-bar';
import {
  buildPurchaseOrderViewConfiguration, parsePurchaseOrderViewConfiguration, PURCHASE_ORDER_STATUS_OPTIONS, PurchaseOrderStatusFilter,
} from './purchase-order-saved-view';
import {
  InventoryOfflineStoreService,
  OfflinePurchaseReceipt,
} from '../../../../core/data-access/inventory-offline-store.service';
import { InventoryWorkflowApiService } from '../../../../core/data-access/inventory-workflow-api.service';
import { PosApiService } from '../../../../core/data-access/pos-api.service';
import { PosOperationalControlsApiService } from '../../../../core/data-access/pos-operational-controls-api.service';
import { RawMaterialApiService } from '../../../../core/data-access/raw-material-api.service';
import { VendorApiService } from '../../../../core/data-access/vendor-api.service';
import {
  CycleCountSchedule,
  CycleCountTask,
  FulfillmentOrder,
  InventoryTransferOrder,
  PurchaseOrder,
  PurchasePriceVarianceReport,
  QualityInspection,
  RecallTarget,
  SupplierReturn,
} from '../../domain/models/inventory-workflow.models';
import { InventoryItemOption, InventoryLocation, InventoryWarehouse } from '../../domain/models/inventory.models';
import { RawMaterial } from '../../domain/models/raw-material.models';
import { Vendor } from '../../domain/models/vendor.models';
import { Product } from '../../../../shared/models/product.models';
import { PickupSlot } from '../../../../shared/models/pos-operational-controls.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { SpreadsheetImport, SpreadsheetImportColumn } from '../../../../shared/ui/spreadsheet-import/spreadsheet-import';
import { SpreadsheetRecord } from '../../../../shared/utils/spreadsheet';
import { importSpreadsheetRows } from '../../../../shared/utils/spreadsheet-import';
import { formatMoney } from '../../../../shared/utils/format-money';
import { printShippingLabel } from '../../../../shared/utils/shipping-label-print';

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

const purchaseOrderImportColumns: SpreadsheetImportColumn[] = [
  { key: 'vendorName', label: 'Nama Vendor', required: true },
  { key: 'warehouseCode', label: 'Kode Gudang', required: true },
  { key: 'itemType', label: 'Jenis Barang', required: true },
  { key: 'sku', label: 'SKU', required: true },
  { key: 'quantity', label: 'Jumlah', required: true, type: 'number' },
  { key: 'unitCost', label: 'Biaya per Unit', required: true, type: 'number' },
  { key: 'expectedDate', label: 'Perkiraan Tanggal Tiba', type: 'date' },
];

const supplierReturnImportColumns: SpreadsheetImportColumn[] = [
  { key: 'vendorName', label: 'Nama Vendor', required: true },
  { key: 'itemType', label: 'Jenis Barang', required: true },
  { key: 'sku', label: 'SKU', required: true },
  { key: 'quantity', label: 'Jumlah', required: true, type: 'number' },
  { key: 'reason', label: 'Alasan Retur', required: true },
];

const transferOrderImportColumns: SpreadsheetImportColumn[] = [
  { key: 'sourceWarehouseCode', label: 'Kode Gudang Asal', required: true },
  { key: 'sourceLocationCode', label: 'Kode Lokasi Asal', required: true },
  { key: 'destinationWarehouseCode', label: 'Kode Gudang Tujuan', required: true },
  { key: 'destinationLocationCode', label: 'Kode Lokasi Tujuan', required: true },
  { key: 'itemType', label: 'Jenis Barang', required: true },
  { key: 'sku', label: 'SKU', required: true },
  { key: 'quantity', label: 'Jumlah', required: true, type: 'number' },
  { key: 'serialNumbers', label: 'Nomor Seri' },
  { key: 'notes', label: 'Catatan' },
];

const cycleCountImportColumns: SpreadsheetImportColumn[] = [
  { key: 'warehouseCode', label: 'Kode Gudang', required: true },
  { key: 'locationCode', label: 'Kode Lokasi', required: true },
  { key: 'name', label: 'Nama Jadwal', required: true },
  { key: 'frequencyDays', label: 'Frekuensi (Hari)', required: true, type: 'number' },
  { key: 'nextDueDate', label: 'Jadwal Berikutnya', type: 'date' },
];

const today = (): string => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};
const daysAgo = (days: number): string => {
  const date = new Date();
  date.setDate(date.getDate() - days);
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
    SpreadsheetImport,
    SavedViewsBar,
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
  private readonly offlineStore = inject(InventoryOfflineStoreService);
  private readonly inventory = inject(InventoryApiService);
  private readonly productsApi = inject(PosApiService);
  private readonly posControlsApi = inject(PosOperationalControlsApiService);
  private readonly rawMaterialsApi = inject(RawMaterialApiService);
  private readonly vendorsApi = inject(VendorApiService);
  private initialized = false;
  protected readonly formatMoney = formatMoney;

  protected readonly section = signal<WorkflowSection>('purchase-orders');
  protected readonly title = computed(() => sectionTitles[this.section()]);
  protected readonly page = signal(1);
  protected readonly pageSize = 20;
  protected readonly total = signal(0);
  protected readonly purchaseOrderStatusOptions = PURCHASE_ORDER_STATUS_OPTIONS;
  protected readonly purchaseOrderStatus = signal<PurchaseOrderStatusFilter>('all');
  protected readonly purchaseOrderSavedConfiguration = computed<SavedViewConfiguration>(() =>
    buildPurchaseOrderViewConfiguration(this.purchaseOrderStatus()));
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  private readonly clockNow = signal(Date.now());
  protected readonly online = signal(typeof navigator === 'undefined' || navigator.onLine);
  protected readonly pendingPurchaseReceipts = signal<OfflinePurchaseReceipt[]>([]);
  protected readonly importingPurchaseOrders = signal(false);
  protected readonly purchaseOrderImportColumns = purchaseOrderImportColumns;
  protected readonly importingSupplierReturns = signal(false);
  protected readonly supplierReturnImportColumns = supplierReturnImportColumns;
  protected readonly importingTransferOrders = signal(false);
  protected readonly transferOrderImportColumns = transferOrderImportColumns;
  protected readonly importingCycleCounts = signal(false);
  protected readonly cycleCountImportColumns = cycleCountImportColumns;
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
  protected readonly priceVarianceReport = signal<PurchasePriceVarianceReport | null>(null);
  protected readonly loadingPriceVariance = signal(false);
  protected readonly varianceFrom = signal(daysAgo(30));
  protected readonly varianceTo = signal(today());
  protected readonly receiptLines = signal<Record<string, {
    quantity: string;
    lotNumber: string;
    expiryDate: string;
    serialNumbers: string;
  }>>({});
  protected readonly landedCosts = signal<Record<string, string>>({});
  protected readonly receiptDueDates = signal<Record<string, string>>({});
  protected readonly receiptEvidenceUrls = signal<Record<string, string>>({});
  protected readonly supplierReturns = signal<SupplierReturn[]>([]);
  protected readonly schedules = signal<CycleCountSchedule[]>([]);
  protected readonly tasks = signal<CycleCountTask[]>([]);
  protected readonly recallTargets = signal<RecallTarget[]>([]);
  protected readonly recallSearch = signal('');
  protected readonly fulfillmentOrders = signal<FulfillmentOrder[]>([]);
  protected readonly pickupSlots = signal<PickupSlot[]>([]);
  protected readonly shipmentQuantities = signal<Record<string, Record<string, string>>>({});
  protected readonly eligibleSales = signal<Array<{
    id: string;
    warehouseId?: string;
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
    scheduledDispatchAt: '',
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
    recipientName: '', deliveryAddress: '', pickupLocation: '', pickupSlotId: '', carrier: '', trackingNumber: '',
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
    const clock = setInterval(() => this.clockNow.set(Date.now()), 30_000);
    this.destroyRef.onDestroy(() => clearInterval(clock));
    if (typeof window !== 'undefined') {
      fromEvent(window, 'online').pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
        this.online.set(true);
        void this.syncPendingPurchaseReceipts();
      });
      fromEvent(window, 'offline').pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.online.set(false));
    }
    void this.loadPendingPurchaseReceipts().then(() => {
      if (this.online()) void this.syncPendingPurchaseReceipts();
    });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const requested = params.get('section');
      const section = requested && requested in sectionTitles
        ? requested as WorkflowSection
        : 'purchase-orders';
      if (section === this.section()) return;
      this.section.set(section);
      if (!this.initialized) return;
      this.page.set(1);
      this.updateItemTypeForSection(section);
      this.loadItemOptions(this.itemType(), this.itemType() === 'product' ? this.productPage() : this.rawMaterialPage());
      this.traceResult.set(null);
      this.load();
    });
    this.updateItemTypeForSection(this.section());
    this.loadReferenceData();
    this.load();
    this.initialized = true;
  }

  protected importSupplierReturns(rows: SpreadsheetRecord[]): void {
    this.importingSupplierReturns.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    importSpreadsheetRows(rows, (row) => {
      const vendorName = String(row['vendorName'] ?? '').trim();
      const itemType = String(row['itemType'] ?? '').trim();
      const sku = String(row['sku'] ?? '').trim();
      const quantity = Number(row['quantity']);
      const reason = String(row['reason'] ?? '').trim();
      const vendor = this.vendors().find((item) =>
        item.active && item.name.toLocaleLowerCase() === vendorName.toLocaleLowerCase(),
      );
      if (!vendor) throw new Error(`Vendor "${vendorName}" tidak ditemukan atau tidak aktif.`);
      if (itemType !== 'product' && itemType !== 'raw-material') {
        throw new Error('Jenis barang harus product atau raw-material.');
      }
      if (!reason) throw new Error('Alasan retur wajib diisi.');
      if (!Number.isFinite(quantity) || quantity <= 0 ||
        (itemType === 'product' && !Number.isSafeInteger(quantity))) {
        throw new Error(`Jumlah retur untuk SKU ${sku} tidak valid.`);
      }
      return this.resolveWorkflowItem(itemType, sku).pipe(switchMap((item) => {
        if (!item) throw new Error(`SKU "${sku}" (${itemType}) tidak ditemukan.`);
        return this.workflows.createSupplierReturn({
          vendorId: vendor.id,
          reason,
          items: [{ itemType, itemId: item.id, quantity: String(quantity) }],
        });
      }));
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.importingSupplierReturns.set(false);
        this.load();
        if (result.failed) this.errorMessage.set(importSummary('retur supplier', result));
        else this.successMessage.set(`${result.created} klaim retur supplier berhasil dicatat.`);
      },
      error: (error: unknown) => {
        this.importingSupplierReturns.set(false);
        this.fail(error, 'Impor retur supplier gagal.');
      },
    });
  }

  protected pageCount(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize));
  }

  protected importTransferOrders(rows: SpreadsheetRecord[]): void {
    this.importingTransferOrders.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    importSpreadsheetRows(rows, (row) => {
      const sourceWarehouseCode = String(row['sourceWarehouseCode'] ?? '').trim();
      const sourceLocationCode = String(row['sourceLocationCode'] ?? '').trim();
      const destinationWarehouseCode = String(row['destinationWarehouseCode'] ?? '').trim();
      const destinationLocationCode = String(row['destinationLocationCode'] ?? '').trim();
      const itemType = String(row['itemType'] ?? '').trim();
      const sku = String(row['sku'] ?? '').trim();
      const quantity = Number(row['quantity']);
      const sourceWarehouse = this.warehouses().find((warehouse) =>
        warehouse.code.toLocaleLowerCase() === sourceWarehouseCode.toLocaleLowerCase(),
      );
      const destinationWarehouse = this.warehouses().find((warehouse) =>
        warehouse.code.toLocaleLowerCase() === destinationWarehouseCode.toLocaleLowerCase(),
      );
      const source = this.locations().find((location) =>
        location.code.toLocaleLowerCase() === sourceLocationCode.toLocaleLowerCase() &&
        location.warehouseId === sourceWarehouse?.id,
      );
      const destination = this.locations().find((location) =>
        location.code.toLocaleLowerCase() === destinationLocationCode.toLocaleLowerCase() &&
        location.warehouseId === destinationWarehouse?.id,
      );
      if (!source) throw new Error(`Lokasi asal ${sourceWarehouseCode}/${sourceLocationCode} tidak ditemukan.`);
      if (!destination) throw new Error(`Lokasi tujuan ${destinationWarehouseCode}/${destinationLocationCode} tidak ditemukan.`);
      if (source.id === destination.id) throw new Error('Lokasi asal dan tujuan tidak boleh sama.');
      if (itemType !== 'product' && itemType !== 'raw-material') {
        throw new Error('Jenis barang harus product atau raw-material.');
      }
      if (!Number.isFinite(quantity) || quantity <= 0 ||
        (itemType === 'product' && !Number.isSafeInteger(quantity))) {
        throw new Error(`Jumlah transfer untuk SKU ${sku} tidak valid.`);
      }

      const serialNumbers = String(row['serialNumbers'] ?? '')
        .split(/[,\n;]+/)
        .map((serial) => serial.trim())
        .filter(Boolean);
      return this.resolveWorkflowItem(itemType, sku).pipe(switchMap((item) => {
        if (!item) throw new Error(`SKU "${sku}" (${itemType}) tidak ditemukan.`);
        if (item.trackingMode === 'serial_number' &&
          (!Number.isSafeInteger(quantity) || serialNumbers.length !== quantity ||
            new Set(serialNumbers).size !== serialNumbers.length)) {
          throw new Error(`SKU ${sku} membutuhkan satu nomor seri unik per unit.`);
        }
        return this.workflows.createTransferOrder({
          sourceLocationId: source.id,
          destinationLocationId: destination.id,
          notes: optionalText(row['notes']) ?? undefined,
          items: [{
            itemType,
            itemId: item.id,
            quantity: String(quantity),
            serialNumbers,
          }],
        });
      }));
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.importingTransferOrders.set(false);
        this.load();
        if (result.failed) this.errorMessage.set(importSummary('transfer order', result));
        else this.successMessage.set(`${result.created} transfer order menunggu alur persetujuan.`);
      },
      error: (error: unknown) => {
        this.importingTransferOrders.set(false);
        this.fail(error, 'Impor transfer order gagal.');
      },
    });
  }

  protected setPage(page: number): void {
    if (page < 1 || page > this.pageCount() || page === this.page()) return;
    this.page.set(page);
    this.load();
  }

  protected importCycleCountSchedules(rows: SpreadsheetRecord[]): void {
    this.importingCycleCounts.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    importSpreadsheetRows(rows, (row) => {
      const warehouseCode = String(row['warehouseCode'] ?? '').trim();
      const locationCode = String(row['locationCode'] ?? '').trim();
      const warehouse = this.warehouses().find((item) =>
        item.code.toLocaleLowerCase() === warehouseCode.toLocaleLowerCase(),
      );
      const location = this.locations().find((item) =>
        item.code.toLocaleLowerCase() === locationCode.toLocaleLowerCase() &&
        item.warehouseId === warehouse?.id,
      );
      if (!location) throw new Error(`Lokasi ${warehouseCode}/${locationCode} tidak ditemukan.`);
      const frequencyDays = Number(row['frequencyDays']);
      if (!Number.isSafeInteger(frequencyDays) || frequencyDays < 1) {
        throw new Error('Frekuensi cycle count harus bilangan bulat minimal 1 hari.');
      }
      return this.workflows.createCycleCountSchedule({
        locationId: location.id,
        name: String(row['name'] ?? '').trim(),
        frequencyDays,
        nextDueDate: optionalText(row['nextDueDate']) ?? undefined,
      });
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.importingCycleCounts.set(false);
        this.load();
        if (result.failed) this.errorMessage.set(importSummary('jadwal cycle count', result));
        else this.successMessage.set(`${result.created} jadwal cycle count berhasil dibuat.`);
      },
      error: (error: unknown) => {
        this.importingCycleCounts.set(false);
        this.fail(error, 'Impor jadwal cycle count gagal.');
      },
    });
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

  protected setPurchaseOrderStatus(status: PurchaseOrderStatusFilter): void {
    this.purchaseOrderStatus.set(parsePurchaseOrderViewConfiguration({ status }));
    this.page.set(1);
    this.load();
  }
  protected applyPurchaseOrderView(configuration: SavedViewConfiguration): void {
    this.setPurchaseOrderStatus(parsePurchaseOrderViewConfiguration(configuration));
  }
  protected setSection(section: WorkflowSection): void {
    this.page.set(1);
    this.section.set(section);
    this.updateItemTypeForSection(section);
    this.loadItemOptions(this.itemType(), this.itemType() === 'product' ? this.productPage() : this.rawMaterialPage());
    this.traceResult.set(null);
    void this.router.navigate(['/admin/inventory-operations', section]);
    this.load();
  }

  private updateItemTypeForSection(section: WorkflowSection): void {
    const itemType = section === 'purchase-orders'
      ? this.purchaseDraft().itemType
      : section === 'supplier-returns'
        ? this.returnDraft().itemType
        : section === 'transfer-orders'
          ? this.transferDraft().itemType
          : this.countDraft().itemType;
    this.itemType.set(itemType);
  }

  protected updatePurchase(key: keyof ReturnType<typeof this.purchaseDraft>, value: string): void {
    this.purchaseDraft.update((draft) => ({ ...draft, [key]: value }));
    if ((key === 'vendorId' || key === 'itemId' || key === 'itemType') && this.purchaseDraft().vendorId && this.purchaseDraft().itemType === 'product' && this.purchaseDraft().itemId) {
      this.vendorsApi.getProductPrice(this.purchaseDraft().vendorId, this.purchaseDraft().itemId).subscribe({
        next: (price: { unitCost: string | number } | null) => { if (price) this.purchaseDraft.update((draft) => ({ ...draft, unitCost: String(price.unitCost) })); },
        error: () => undefined,
      });
    }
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

  protected selectFulfillmentSale(saleId: string): void {
    this.fulfillmentDraft.update((draft) => ({ ...draft, saleId, pickupSlotId: '' }));
    this.pickupSlots.set([]);
    const sale = this.eligibleSales().find((item) => item.id === saleId);
    if (!sale?.warehouseId) return;
    this.posControlsApi.listPickupSlots(sale.warehouseId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (slots) => this.pickupSlots.set(slots),
      error: (error: unknown) => this.fail(error, 'Slot pickup gagal dimuat untuk gudang transaksi.'),
    });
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

  protected setReceiptDueDate(orderId: string, value: string): void {
    this.receiptDueDates.update((dates) => ({ ...dates, [orderId]: value }));
  }

  protected setReceiptEvidenceUrls(orderId: string, value: string): void {
    this.receiptEvidenceUrls.update((urls) => ({ ...urls, [orderId]: value }));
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

  protected importPurchaseOrders(rows: SpreadsheetRecord[]): void {
    this.importingPurchaseOrders.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    importSpreadsheetRows(rows, (row) => {
      const vendorName = String(row['vendorName'] ?? '').trim();
      const warehouseCode = String(row['warehouseCode'] ?? '').trim();
      const itemType = String(row['itemType'] ?? '').trim();
      const sku = String(row['sku'] ?? '').trim();
      const quantity = Number(row['quantity']);
      const unitCost = Number(row['unitCost']);
      const vendor = this.vendors().find((item) =>
        item.active && item.name.toLocaleLowerCase() === vendorName.toLocaleLowerCase(),
      );
      if (!vendor) throw new Error(`Vendor "${vendorName}" tidak ditemukan atau tidak aktif.`);
      const warehouse = this.warehouses().find((item) =>
        item.code.toLocaleLowerCase() === warehouseCode.toLocaleLowerCase(),
      );
      if (!warehouse) throw new Error(`Gudang dengan kode "${warehouseCode}" tidak ditemukan.`);
      if (itemType !== 'product' && itemType !== 'raw-material') {
        throw new Error('Jenis barang harus product atau raw-material.');
      }
      if (!Number.isFinite(quantity) || quantity <= 0 ||
        (itemType === 'product' && !Number.isSafeInteger(quantity))) {
        throw new Error(`Jumlah untuk SKU ${sku} tidak valid.`);
      }
      if (!Number.isFinite(unitCost) || unitCost < 0) {
        throw new Error(`Biaya per unit untuk SKU ${sku} tidak valid.`);
      }

      return this.resolveWorkflowItem(itemType, sku).pipe(switchMap((item) => {
        if (!item) throw new Error(`SKU "${sku}" (${itemType}) tidak ditemukan.`);
        return this.workflows.createPurchaseOrder({
          vendorId: vendor.id,
          warehouseId: warehouse.id,
          expectedDate: optionalText(row['expectedDate']) ?? undefined,
          items: [{
            itemType,
            itemId: item.id,
            orderedQuantity: String(quantity),
            unitCost: String(unitCost),
          }],
        });
      }));
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.importingPurchaseOrders.set(false);
        this.load();
        if (result.failed) {
          this.errorMessage.set(importSummary('purchase order', result));
        } else {
          this.successMessage.set(`${result.created} purchase order draft berhasil dibuat. Periksa dan pesan PO secara terpisah.`);
        }
      },
      error: (error: unknown) => {
        this.importingPurchaseOrders.set(false);
        this.fail(error, 'Impor purchase order gagal.');
      },
    });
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

  protected lateDeliveryDays(order: PurchaseOrder): number {
    if (!['ordered', 'partially_received'].includes(order.status)) return 0;
    const expected = order.supplierResponse?.expectedArrivalDate || order.expectedDate;
    if (!expected) return 0;
    const expectedDay = Date.parse(`${expected.slice(0, 10)}T00:00:00Z`);
    const currentDay = Date.parse(`${today()}T00:00:00Z`);
    return Number.isFinite(expectedDay) ? Math.max(0, Math.floor((currentDay - expectedDay) / 86_400_000)) : 0;
  }

  protected lateDeliveryCount(): number {
    return this.purchaseOrders().filter((order) => this.lateDeliveryDays(order) > 0).length;
  }

  protected receivePurchaseOrder(order: PurchaseOrder): void {
    if (this.pendingPurchaseReceipts().some((receipt) => receipt.purchaseOrderId === order.id)) {
      this.errorMessage.set('Penerimaan PO ini masih menunggu sinkronisasi; cegah penerimaan ganda sebelum status server diperbarui.');
      return;
    }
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
    const userId = this.auth.user()?.id;
    if (!userId) {
      this.errorMessage.set('Sesi pengguna tidak tersedia; masuk kembali sebelum menyimpan penerimaan.');
      return;
    }
    const evidenceUrls = [...new Set((this.receiptEvidenceUrls()[order.id] || '')
      .split(/\r?\n/).map((url) => url.trim()).filter(Boolean))];
    if (evidenceUrls.length > 10 || evidenceUrls.some((value) => {
      try { return new URL(value).protocol !== 'https:'; } catch { return true; }
    })) {
      this.errorMessage.set('Masukkan maksimal 10 tautan bukti yang valid dan menggunakan HTTPS.');
      return;
    }
    const payload = {
      idempotencyKey: crypto.randomUUID(),
      landedCostAmount: this.landedCosts()[order.id] || '0',
      ...(evidenceUrls.length ? { evidenceUrls } : {}),
      ...(this.receiptDueDates()[order.id] ? { dueDate: this.receiptDueDates()[order.id] } : {}),
      lines: lines.map((line) => line.receipt),
    };
    this.saving.set(true);
    this.errorMessage.set('');
    void this.offlineStore.enqueuePurchaseReceipt(String(userId), order.id, payload).then(async () => {
      const current = { ...this.receiptLines() };
      for (const { line } of lines) delete current[line.id];
      this.receiptLines.set(current);
      this.setLandedCost(order.id, '0');
      this.setReceiptDueDate(order.id, '');
      this.setReceiptEvidenceUrls(order.id, '');
      this.successMessage.set('Penerimaan PO tersimpan di antrean aman untuk sinkronisasi.');
      await this.loadPendingPurchaseReceipts();
      this.saving.set(false);
      if (this.online()) await this.syncPendingPurchaseReceipts();
    }).catch((error: unknown) => {
      this.saving.set(false);
      this.fail(error, 'Penerimaan PO tidak dapat disimpan ke antrean offline.');
    });
  }

  protected syncPurchaseReceipts(): void {
    void this.syncPendingPurchaseReceipts();
  }

  protected hasPendingReceipt(purchaseOrderId: string): boolean {
    return this.pendingPurchaseReceipts().some((receipt) => receipt.purchaseOrderId === purchaseOrderId);
  }

  private async loadPendingPurchaseReceipts(): Promise<void> {
    const userId = this.auth.user()?.id;
    if (!userId) {
      this.pendingPurchaseReceipts.set([]);
      return;
    }
    try {
      this.pendingPurchaseReceipts.set(await this.offlineStore.listPurchaseReceipts(String(userId)));
    } catch (error) {
      this.fail(error, 'Antrean penerimaan offline tidak dapat dibaca.');
    }
  }

  private async syncPendingPurchaseReceipts(): Promise<void> {
    const userId = this.auth.user()?.id;
    if (!userId || !this.online() || this.saving()) return;
    this.saving.set(true);
    this.errorMessage.set('');
    let synced = 0;
    try {
      const queued = await this.offlineStore.listPurchaseReceipts(String(userId));
      for (const record of queued) {
        try {
          await firstValueFrom(this.workflows.receivePurchaseOrder(record.purchaseOrderId, record.payload));
          await this.offlineStore.removePurchaseReceipt(record.id);
          synced += 1;
        } catch (error) {
          const message = apiErrorMessage(error, 'Sinkronisasi gagal; penerimaan tetap tersimpan dan aman untuk dicoba ulang.');
          await this.offlineStore.updatePurchaseReceiptError(record.id, message);
          this.errorMessage.set(message);
          break;
        }
      }
    } catch (error) {
      this.fail(error, 'Antrean penerimaan PO tidak dapat disinkronkan.');
    } finally {
      this.saving.set(false);
      await this.loadPendingPurchaseReceipts();
      if (synced && this.online()) this.load();
    }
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
    if (draft.scheduledDispatchAt && new Date(draft.scheduledDispatchAt).getTime() <= Date.now()) {
      this.errorMessage.set('Jadwal dispatch harus berada di masa depan.');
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
      ...(draft.scheduledDispatchAt ? { scheduledDispatchAt: new Date(draft.scheduledDispatchAt).toISOString() } : {}),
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

  protected isTransferScheduled(order: InventoryTransferOrder): boolean {
    return Boolean(order.scheduledDispatchAt && new Date(order.scheduledDispatchAt).getTime() > this.clockNow());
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
        (draft.fulfillmentType === 'pickup' && (!draft.pickupLocation.trim() || !draft.pickupSlotId))) {
      this.errorMessage.set('Pilih transaksi, slot pickup yang masih tersedia, dan tujuan pickup atau detail penerima/alamat.');
      return;
    }
    this.run(this.workflows.createFulfillmentOrder({
      saleId: draft.saleId,
      fulfillmentType: draft.fulfillmentType as 'pickup' | 'delivery',
      ...(draft.fulfillmentType === 'pickup'
        ? { pickupLocation: draft.pickupLocation.trim(), pickupSlotId: draft.pickupSlotId }
        : { recipientName: draft.recipientName.trim(), deliveryAddress: draft.deliveryAddress.trim() }),
    }), 'Pesanan fulfillment berhasil dibuat.');
  }

  protected transitionFulfillment(order: FulfillmentOrder): void {
    const next: Record<FulfillmentOrder['status'], string | null> = order.fulfillmentType === 'pickup'
      ? {
          pending: 'picking', picking: 'packed', packed: 'ready', ready: 'collected',
        partially_shipped: null, shipped: null, delivered: null, collected: null, cancelled: null,
        }
      : {
          pending: 'picking', picking: 'packed', packed: 'shipped', shipped: 'delivered',
        partially_shipped: null, delivered: null, ready: null, collected: null, cancelled: null,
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

  protected remainingFulfillmentQuantity(order: FulfillmentOrder, saleItemId: string): number {
    const saleItem = order.sale?.items?.find((item) => item.id === saleItemId);
    if (!saleItem) return 0;
    const alreadyShipped = (order.shipments ?? [])
      .filter((shipment) => shipment.status !== 'cancelled')
      .flatMap((shipment) => shipment.items)
      .filter((line) => line.saleItemId === saleItemId)
      .reduce((sum, line) => sum + Number(line.quantity), 0);
    return Math.max(0, Number(saleItem.quantity) - alreadyShipped);
  }

  protected setShipmentQuantity(orderId: string, saleItemId: string, value: string | number | null): void {
    this.shipmentQuantities.update((quantities) => ({
      ...quantities,
      [orderId]: {
        ...quantities[orderId],
        [saleItemId]: value === null || value === '' ? '' : String(value),
      },
    }));
  }

  protected createShipment(order: FulfillmentOrder): void {
    const draft = this.fulfillmentDraft();
    const items = (order.sale?.items ?? []).flatMap((item) => {
      if (!item.id) return [];
      const quantity = this.shipmentQuantities()[order.id]?.[item.id] ?? '';
      return Number(quantity) > 0 ? [{ saleItemId: item.id, quantity }] : [];
    });
    if (!draft.carrier.trim() || !draft.trackingNumber.trim() || !items.length) {
      this.errorMessage.set('Isi kurir, resi, dan jumlah minimal satu barang untuk paket ini.');
      return;
    }
    this.run(this.workflows.createFulfillmentShipment(order.id, {
      carrier: draft.carrier.trim(),
      trackingNumber: draft.trackingNumber.trim(),
      items,
    }), 'Paket pengiriman dicatat.', () => {
      this.shipmentQuantities.update((quantities) => ({ ...quantities, [order.id]: {} }));
    });
  }

  protected deliverShipment(shipmentId: string): void {
    this.run(this.workflows.deliverFulfillmentShipment(shipmentId), 'Paket ditandai telah diterima.');
  }

  protected printShipmentLabel(order: FulfillmentOrder, shipment?: NonNullable<FulfillmentOrder['shipments']>[number]): void {
    const carrier = shipment?.carrier ?? order.carrier ?? '';
    const trackingNumber = shipment?.trackingNumber ?? order.trackingNumber ?? '';
    const saleItems = order.sale?.items ?? [];
    const items = shipment
      ? shipment.items.map((line) => ({
          name: line.saleItem?.name ?? saleItems.find((item) => item.id === line.saleItemId)?.name ?? 'Barang',
          quantity: line.quantity,
        }))
      : saleItems.map((item) => ({ name: item.name, quantity: item.quantity }));
    const printed = printShippingLabel({
      orderId: order.saleId,
      packageId: shipment?.id,
      carrier,
      trackingNumber,
      recipientName: order.recipientName ?? order.sale?.customer?.name ?? 'Penerima',
      phone: order.sale?.customer?.phone ?? order.sale?.customerPhone,
      address: order.deliveryAddress ?? order.sale?.fulfillmentDetails?.deliveryAddress ?? '',
      postalCode: order.sale?.fulfillmentDetails?.postalCode,
      items,
    });
    if (!printed) this.errorMessage.set('Label tidak dapat dicetak. Izinkan popup browser dan periksa nomor resi.');
  }

  protected usesShipmentPackages(order: FulfillmentOrder): boolean {
    return order.fulfillmentType === 'delivery' &&
      ((order.shipments?.length ?? 0) > 0 || ['packed', 'partially_shipped'].includes(order.status));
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
      partially_shipped: 'Paket berikutnya',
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

  private resolveWorkflowItem(type: ItemType, sku: string): Observable<InventoryItemOption | undefined> {
    if (type === 'product') {
      return this.productsApi.getProducts({ page: 1, limit: 10, search: sku }).pipe(
        map((result) => result.data.find((item) =>
          item.sku.toLocaleLowerCase() === sku.toLocaleLowerCase(),
        )),
        map((item) => item ? {
          id: item.id, sku: item.sku, name: item.name, unit: item.unit, stock: item.stock,
          trackingMode: item.trackingMode,
        } : undefined),
      );
    }
    return this.rawMaterialsApi.getRawMaterials({ page: 1, limit: 10, search: sku }).pipe(
      map((result) => result.data.find((item) =>
        item.sku.toLocaleLowerCase() === sku.toLocaleLowerCase(),
      )),
      map((item) => item ? {
        id: item.id, sku: item.sku, name: item.name, unit: item.unit, stock: item.stock,
        trackingMode: item.trackingMode,
      } : undefined),
    );
  }

  protected load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    const query = { page: this.page(), limit: this.pageSize };
    let request: Observable<{ data: unknown[]; pagination: { total: number } }>;
    switch (this.section()) {
      case 'purchase-orders':
        request = this.workflows.getPurchaseOrders({ ...query, status: this.purchaseOrderStatus() });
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

  protected loadPurchasePriceVariance(): void {
    const from = this.varianceFrom();
    const to = this.varianceTo();
    if (!from || !to || from > to) {
      this.errorMessage.set('Periode laporan selisih harga tidak valid.');
      return;
    }
    this.loadingPriceVariance.set(true);
    this.workflows.getPurchasePriceVariance({ from, to, page: 1, limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (report) => {
          this.priceVarianceReport.set(report);
          this.loadingPriceVariance.set(false);
        },
        error: (error: unknown) => {
          this.loadingPriceVariance.set(false);
          this.fail(error, 'Laporan selisih harga pembelian gagal dimuat.');
        },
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

function optionalText(value: unknown): string | null {
  const text = String(value ?? '').trim();
  return text || null;
}

function importSummary(entity: string, result: { created: number; failed: number; failures: string[] }): string {
  const details = result.failures.length ? ` ${result.failures.join(' ')}` : '';
  return `${result.created} ${entity} berhasil, ${result.failed} gagal.${details}`;
}
