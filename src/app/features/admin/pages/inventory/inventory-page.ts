import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EMPTY, defer, forkJoin, Observable, Subject, catchError, debounceTime, map, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import { BranchApiService } from '../../../../core/data-access/branch-api.service';
import { PosApiService } from '../../../../core/data-access/pos-api.service';
import { RawMaterialApiService } from '../../../../core/data-access/raw-material-api.service';
import {
  InventoryBalance,
  InventoryItemLine,
  InventoryItemOption,
  InventoryLot,
  InventoryMovement,
  InventoryReorderAlert,
  InventoryReorderSetting,
  InventoryStocktake,
  InventoryWarehouse,
} from '../../domain/models/inventory.models';
import { StoreBranch } from '../../../../shared/models/branch.models';
import { RawMaterial } from '../../domain/models/raw-material.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { SpreadsheetImport, SpreadsheetImportColumn } from '../../../../shared/ui/spreadsheet-import/spreadsheet-import';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';
import { SpreadsheetRecord } from '../../../../shared/utils/spreadsheet';
import { Product } from '../../../../shared/models/product.models';

type InventoryTab = 'stock' | 'reorder' | 'warehouses' | 'receipt' | 'adjustment' | 'transfer' | 'stocktake' | 'expiry' | 'movements';
type ItemType = 'product' | 'raw-material';
type InventoryDraftLine = InventoryItemLine & { itemName: string; sku: string };
type StocktakeDraftLine = {
  itemType: ItemType;
  itemId: string;
  itemName: string;
  sku: string;
  countedQuantity: number;
  serialNumbers: string[];
  lotNumber?: string;
  expiryDate?: string;
};

const openingStockImportColumns: SpreadsheetImportColumn[] = [
  { key: 'itemType', label: 'Jenis Barang', required: true },
  { key: 'sku', label: 'SKU', required: true },
  { key: 'quantity', label: 'Jumlah', required: true, type: 'number' },
  { key: 'unitCost', label: 'Biaya per Unit', type: 'number' },
  { key: 'lotNumber', label: 'Nomor Batch' },
  { key: 'expiryDate', label: 'Tanggal Kedaluwarsa', type: 'date' },
  { key: 'serialNumbers', label: 'Nomor Seri' },
];

const today = (): string => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, FormsModule, UiAdminShell, UiButton, UiFormField, UiPagination, SpreadsheetImport],
  selector: 'app-inventory-page',
  styleUrl: './inventory-page.scss',
  templateUrl: './inventory-page.html',
})
export class InventoryPage implements OnInit {
  private readonly inventory = inject(InventoryApiService);
  private readonly branchApi = inject(BranchApiService);
  private readonly productsApi = inject(PosApiService);
  private readonly rawMaterialsApi = inject(RawMaterialApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly itemNameCache: Record<ItemType, Map<string, string>> = {
    product: new Map(),
    'raw-material': new Map(),
  };
  private readonly balanceQueries = new Subject<{ page: number; search: string }>();

  protected readonly formatMoney = formatMoney;
  protected readonly tabs: Array<{ id: InventoryTab; label: string }> = [
    { id: 'stock', label: 'Saldo Stok' },
    { id: 'reorder', label: 'Restock' },
    { id: 'warehouses', label: 'Gudang & Lokasi' },
    { id: 'receipt', label: 'Penerimaan' },
    { id: 'adjustment', label: 'Penyesuaian' },
    { id: 'transfer', label: 'Transfer' },
    { id: 'stocktake', label: 'Stock Opname' },
    { id: 'expiry', label: 'Kedaluwarsa' },
    { id: 'movements', label: 'Mutasi' },
  ];
  protected readonly activeTab = signal<InventoryTab>('stock');
  protected readonly loading = signal(false);
  protected readonly loadingBalances = signal(false);
  protected readonly loadingItems = signal(false);
  protected readonly loadingReorder = signal(false);
  protected readonly saving = signal(false);
  protected readonly importingStock = signal(false);
  protected readonly openingStockImportColumns = openingStockImportColumns;
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly search = signal('');
  protected readonly warehouses = signal<InventoryWarehouse[]>([]);
  protected readonly branches = signal<StoreBranch[]>([]);
  protected readonly balances = signal<InventoryBalance[]>([]);
  protected readonly balancePage = signal(1);
  protected readonly balancePageSize = 20;
  protected readonly balanceTotal = signal(0);
  protected readonly reorderAlerts = signal<InventoryReorderAlert[]>([]);
  protected readonly reorderPage = signal(1);
  protected readonly reorderPageSize = 20;
  protected readonly reorderTotal = signal(0);
  protected readonly reorderWarehouseId = signal('');
  protected readonly reorderItemType = signal<ItemType>('product');
  protected readonly reorderItemId = signal('');
  protected readonly reorderPointDraft = signal('0');
  protected readonly reorderQuantityDraft = signal('0');
  protected readonly movements = signal<InventoryMovement[]>([]);
  protected readonly expiringLots = signal<InventoryLot[]>([]);
  protected readonly stocktakes = signal<InventoryStocktake[]>([]);
  protected readonly products = signal<InventoryItemOption[]>([]);
  protected readonly rawMaterials = signal<InventoryItemOption[]>([]);
  protected readonly productPage = signal(1);
  protected readonly productTotal = signal(0);
  protected readonly rawMaterialPage = signal(1);
  protected readonly rawMaterialTotal = signal(0);
  protected readonly itemPageSize = 20;
  private readonly itemRequestIds: Record<ItemType, number> = { product: 0, 'raw-material': 0 };
  protected readonly warehouseDraft = signal({ code: '', name: '', locationName: 'Lokasi Utama', branchId: '' });
  protected readonly locationDraft = signal({ warehouseId: '', code: '', name: '' });
  protected readonly receiptDraft = signal({
    locationId: '', itemType: 'product' as ItemType, itemId: '', quantity: '',
    unitCost: '', lotNumber: '', expiryDate: '', serials: '', reference: '',
  });
  protected readonly receiptLines = signal<InventoryDraftLine[]>([]);
  protected readonly adjustmentDraft = signal({
    locationId: '', itemType: 'product' as ItemType, itemId: '', direction: 'in' as 'in' | 'out',
    quantity: '', unitCost: '', lotNumber: '', expiryDate: '', serials: '', reason: '',
  });
  protected readonly transferDraft = signal({
    fromLocationId: '', toLocationId: '', itemType: 'product' as ItemType,
    itemId: '', quantity: '', serials: '',
  });
  protected readonly transferLines = signal<InventoryDraftLine[]>([]);
  protected readonly stocktakeDraft = signal({
    locationId: '', itemType: 'product' as ItemType, itemId: '', countedQuantity: 0,
    serials: '', lotNumber: '', expiryDate: '', countDate: today(), notes: '',
  });
  protected readonly stocktakeLines = signal<StocktakeDraftLine[]>([]);
  protected readonly trackingDraft = signal({
    itemType: 'product' as ItemType, itemId: '', trackingMode: 'none' as 'none' | 'batch_expiry' | 'serial_number',
  });
  protected readonly itemOptions = computed(() =>
    this.activeItemType() === 'product' ? this.products() : this.rawMaterials(),
  );
  protected readonly activeItemType = signal<ItemType>('product');
  protected readonly visibleBalances = computed(() => this.balances());
  protected readonly itemPage = computed(() =>
    this.activeItemType() === 'product' ? this.productPage() : this.rawMaterialPage(),
  );
  protected readonly itemTotal = computed(() =>
    this.activeItemType() === 'product' ? this.productTotal() : this.rawMaterialTotal(),
  );
  protected readonly itemPageCount = computed(() =>
    Math.max(1, Math.ceil(this.itemTotal() / this.itemPageSize)),
  );
  protected readonly balancePageCount = computed(() =>
    Math.max(1, Math.ceil(this.balanceTotal() / this.balancePageSize)),
  );
  protected readonly reorderPageCount = computed(() =>
    Math.max(1, Math.ceil(this.reorderTotal() / this.reorderPageSize)),
  );
  protected readonly locations = computed(() =>
    this.warehouses().flatMap((warehouse) =>
      warehouse.locations
        .filter((location) => location.active)
        .map((location) => ({ ...location, warehouseName: warehouse.name })),
    ),
  );
  protected readonly summary = computed(() => ({
    skuCount: this.balanceTotal(),
    stockValue: this.balances().reduce((sum, balance) => sum + Number(balance.totalValue), 0),
    lowStock: this.balances().filter((balance) => Number(balance.available) <= 0).length,
    expiringCount: this.expiringLots().length,
  }));

  ngOnInit(): void {
    this.balanceQueries.pipe(
      debounceTime(250),
      switchMap((query) => this.inventory.getBalances({ ...query, limit: this.balancePageSize }).pipe(
        map((result) => ({ query, result })),
        catchError((error: unknown) => {
          this.fail(error, 'Saldo inventory gagal dimuat.');
          return EMPTY;
        }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ query, result }) => {
      this.balances.set(result.data);
      this.balanceTotal.set(result.pagination.total);
      this.balancePage.set(query.page);
      this.loadingBalances.set(false);
    });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.loadBalances(this.balancePage(), this.search().trim());
    const reorderWarehouseId = this.reorderWarehouseId();
    forkJoin({
      warehouses: this.inventory.getWarehouses(),
      branches: this.branchApi.list(),
      reorderAlerts: this.inventory.getReorderAlerts({
        page: this.reorderPage(),
        limit: this.reorderPageSize,
        ...(reorderWarehouseId ? { warehouseId: reorderWarehouseId } : {}),
      }),
      movements: this.inventory.getMovements({ page: 1, limit: 50 }),
      expiring: this.inventory.getExpiringLots({ page: 1, limit: 50, days: 90 }),
      stocktakes: this.inventory.getStocktakes({ page: 1, limit: 50 }),
      products: this.productsApi.getProducts({ page: this.productPage(), limit: this.itemPageSize }),
      rawMaterials: this.rawMaterialsApi.getRawMaterials({ page: this.rawMaterialPage(), limit: this.itemPageSize }),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.warehouses.set(result.warehouses);
        this.branches.set(result.branches.filter((branch) => branch.active));
        const firstActiveBranch = result.branches.find((branch) => branch.active);
        if (!this.warehouseDraft().branchId && firstActiveBranch) {
          this.warehouseDraft.update((draft) => ({ ...draft, branchId: firstActiveBranch.id }));
        }
        this.reorderAlerts.set(result.reorderAlerts.data);
        this.reorderTotal.set(result.reorderAlerts.pagination.total);
        this.movements.set(result.movements.data);
        this.expiringLots.set(result.expiring.data);
        this.stocktakes.set(result.stocktakes.data);
        this.products.set(result.products.data);
        this.productTotal.set(result.products.pagination.total);
        this.rawMaterials.set(result.rawMaterials.data);
        this.rawMaterialTotal.set(result.rawMaterials.pagination.total);
        this.itemNamesFromPage('product', result.products.data);
        this.itemNamesFromPage('raw-material', result.rawMaterials.data);
        this.setMissingLocations();
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Data inventory gagal dimuat.'),
    });
  }

  protected setTab(tab: InventoryTab): void {
    this.activeTab.set(tab);
    this.activeItemType.set(this.itemTypeForTab(tab));
    this.errorMessage.set('');
    this.successMessage.set('');
  }

  protected searchBalances(value: string): void {
    this.search.set(value);
    this.balancePage.set(1);
    this.loadBalances(1, value.trim());
  }

  protected setBalancePage(page: number): void {
    const pageCount = Math.max(1, Math.ceil(this.balanceTotal() / this.balancePageSize));
    if (page < 1 || page > pageCount || page === this.balancePage()) return;
    this.balancePage.set(page);
    this.loadBalances(page, this.search().trim());
  }

  protected setReorderPage(page: number): void {
    if (page < 1 || page > this.reorderPageCount() || page === this.reorderPage()) return;
    this.loadReorderAlerts(page);
  }

  protected setReorderWarehouse(value: string): void {
    this.reorderWarehouseId.set(value);
    this.loadReorderAlerts(1);
    this.loadSelectedReorderSetting();
  }

  protected setReorderItemType(value: string): void {
    const itemType = value as ItemType;
    this.reorderItemType.set(itemType);
    this.reorderItemId.set('');
    this.activeItemType.set(itemType);
    this.reorderPointDraft.set('0');
    this.reorderQuantityDraft.set('0');
    this.loadItems(itemType, 1);
  }

  protected setReorderItem(value: string): void {
    this.reorderItemId.set(value);
    this.loadSelectedReorderSetting();
  }

  protected setReorderPoint(value: string): void {
    this.reorderPointDraft.set(value);
  }

  protected setReorderQuantity(value: string): void {
    this.reorderQuantityDraft.set(value);
  }

  protected saveReorderSetting(): void {
    const warehouseId = this.reorderWarehouseId();
    const itemId = this.reorderItemId();
    const reorderPoint = Number(this.reorderPointDraft());
    const reorderQuantity = Number(this.reorderQuantityDraft());
    if (!warehouseId || !itemId || !Number.isFinite(reorderPoint) ||
      !Number.isFinite(reorderQuantity) || reorderPoint < 0 ||
      reorderQuantity < reorderPoint) {
      this.errorMessage.set('Pilih gudang dan barang, lalu pastikan jumlah restock minimal sama dengan ambang.');
      return;
    }
    const input: InventoryReorderSetting = {
      warehouseId,
      itemType: this.reorderItemType(),
      itemId,
      reorderPoint,
      reorderQuantity,
      customized: true,
    };
    this.saving.set(true);
    this.errorMessage.set('');
    this.inventory.saveReorderSetting(input).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set('Ambang dan jumlah restock per gudang berhasil disimpan.');
        this.loadReorderAlerts(1);
      },
      error: (error: unknown) => this.fail(error, 'Pengaturan restock gagal disimpan.'),
    });
  }

  protected setItemPage(page: number): void {
    if (page < 1 || page > this.itemPageCount() || page === this.itemPage()) return;
    const itemType = this.activeItemType();
    this.clearActiveItemSelection();
    this.loadItems(itemType, page);
  }

  protected setReceiptType(value: string): void {
    const itemType = value as ItemType;
    this.receiptDraft.update((draft) => ({ ...draft, itemType, itemId: '' }));
    this.activeItemType.set(itemType);
    this.loadItems(itemType, 1);
  }

  protected setAdjustmentType(value: string): void {
    const itemType = value as ItemType;
    this.adjustmentDraft.update((draft) => ({ ...draft, itemType, itemId: '' }));
    this.activeItemType.set(itemType);
    this.loadItems(itemType, 1);
  }

  protected setTransferType(value: string): void {
    const itemType = value as ItemType;
    this.transferDraft.update((draft) => ({ ...draft, itemType, itemId: '' }));
    this.activeItemType.set(itemType);
    this.loadItems(itemType, 1);
  }

  protected setStocktakeType(value: string): void {
    const itemType = value as ItemType;
    this.stocktakeDraft.update((draft) => ({ ...draft, itemType, itemId: '' }));
    this.activeItemType.set(itemType);
    this.loadItems(itemType, 1);
  }

  protected setTrackingType(value: string): void {
    const itemType = value as ItemType;
    this.trackingDraft.update((draft) => ({ ...draft, itemType, itemId: '' }));
    this.activeItemType.set(itemType);
    this.loadItems(itemType, 1);
  }

  protected updateTrackingMode(value: string): void {
    const trackingMode = value as 'none' | 'batch_expiry' | 'serial_number';
    this.trackingDraft.update((draft) => ({ ...draft, trackingMode }));
  }

  protected updateTrackingItemId(value: string): void {
    this.trackingDraft.update((draft) => ({ ...draft, itemId: value }));
  }

  protected updateWarehouseDraft(field: keyof ReturnType<typeof this.warehouseDraft>, value: string): void {
    this.warehouseDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected updateLocationDraft(field: keyof ReturnType<typeof this.locationDraft>, value: string): void {
    this.locationDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected updateReceiptDraft(field: keyof ReturnType<typeof this.receiptDraft>, value: string): void {
    this.receiptDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected updateAdjustmentDraft(
    field: keyof ReturnType<typeof this.adjustmentDraft>,
    value: string,
  ): void {
    this.adjustmentDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected updateTransferDraft(field: keyof ReturnType<typeof this.transferDraft>, value: string): void {
    this.transferDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected updateStocktakeDraft(
    field: keyof ReturnType<typeof this.stocktakeDraft>,
    value: string | number,
  ): void {
    this.stocktakeDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected warehouseName(warehouseId: string): string {
    return this.warehouses().find((warehouse) => warehouse.id === warehouseId)?.name ?? '-';
  }

  protected trackingLabel(mode: string): string {
    return mode === 'batch_expiry' ? 'Batch / kedaluwarsa' : mode === 'serial_number' ? 'Nomor seri' : 'Tidak dilacak';
  }

  protected saveWarehouse(): void {
    const draft = this.warehouseDraft();
    this.submit(this.inventory.createWarehouse(draft), 'Gudang berhasil dibuat.');
    this.warehouseDraft.update((draft) => ({ ...draft, code: '', name: '', locationName: 'Lokasi Utama' }));
  }

  protected makeDefault(id: string): void {
    this.submit(this.inventory.setDefaultWarehouse(id), 'Gudang default POS berhasil diubah.');
  }

  protected saveLocation(): void {
    const draft = this.locationDraft();
    if (!draft.warehouseId) return this.errorMessage.set('Pilih gudang untuk lokasi baru.');
    this.submit(this.inventory.createLocation(draft.warehouseId, { code: draft.code, name: draft.name }), 'Lokasi berhasil dibuat.');
    this.locationDraft.update((current) => ({ ...current, code: '', name: '' }));
  }

  protected addReceiptLine(): void {
    const draft = this.receiptDraft();
    const item = this.itemOptions().find((option) => option.id === draft.itemId);
    const quantity = Number(draft.quantity);
    if (!item || !Number.isFinite(quantity) || quantity <= 0 ||
      (draft.itemType === 'product' && !Number.isSafeInteger(quantity))) {
      this.errorMessage.set('Pilih barang dan masukkan jumlah penerimaan yang valid.');
      return;
    }
    this.receiptLines.update((lines) => [...lines, {
      itemType: draft.itemType,
      itemId: item.id,
      itemName: item.name,
      sku: item.sku,
      quantity: String(quantity),
      unitCost: draft.unitCost || String(item.costPrice ?? item.unitCost ?? 0),
      lotNumber: draft.lotNumber || undefined,
      expiryDate: draft.expiryDate || undefined,
      serialNumbers: this.parseSerials(draft.serials),
    }]);
    this.receiptDraft.update((current) => ({
      ...current, itemId: '', quantity: '', unitCost: '', lotNumber: '', expiryDate: '', serials: '',
    }));
    this.errorMessage.set('');
  }

  protected removeReceiptLine(index: number): void {
    this.receiptLines.update((lines) => lines.filter((_line, lineIndex) => lineIndex !== index));
  }

  protected receive(): void {
    const draft = this.receiptDraft();
    const lines = this.receiptLines();
    if (!draft.locationId || !lines.length) return this.errorMessage.set('Pilih lokasi dan tambahkan minimal satu baris penerimaan.');
    this.submit(this.inventory.receive({
      locationId: draft.locationId,
      reference: draft.reference || undefined,
      lines: lines.map(({ itemName: _itemName, sku: _sku, ...line }) => line),
    }), 'Penerimaan stok berhasil dicatat.', () => this.receiptLines.set([]));
  }

  protected importOpeningStock(rows: SpreadsheetRecord[]): void {
    const locationId = this.receiptDraft().locationId;
    if (!locationId) {
      this.errorMessage.set('Pilih lokasi tujuan sebelum mengimpor stok awal.');
      return;
    }

    this.importingStock.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    const lookups = rows.map((row) => defer(() => {
      const itemType = String(row['itemType'] ?? '').trim();
      if (itemType !== 'product' && itemType !== 'raw-material') {
        throw new Error('Jenis barang harus product atau raw-material.');
      }
      const sku = String(row['sku'] ?? '').trim();
      const quantity = Number(row['quantity']);
      if (!Number.isFinite(quantity) || quantity <= 0 ||
        (itemType === 'product' && !Number.isSafeInteger(quantity))) {
        throw new Error(`Jumlah stok untuk SKU ${sku} tidak valid.`);
      }
      const item$: Observable<Product | RawMaterial | undefined> = itemType === 'product'
        ? this.productsApi.getProducts({ page: 1, limit: 100, search: sku })
          .pipe(map((result) => result.data.find((candidate) =>
            candidate.sku.toLocaleLowerCase() === sku.toLocaleLowerCase(),
          )))
        : this.rawMaterialsApi.getRawMaterials({ page: 1, limit: 100, search: sku })
          .pipe(map((result) => result.data.find((candidate) =>
            candidate.sku.toLocaleLowerCase() === sku.toLocaleLowerCase(),
          )));
      return item$.pipe(map((item) => {
        if (!item) throw new Error(`SKU ${sku} (${itemType}) tidak ditemukan.`);
        const unitCost = row['unitCost'] === null || row['unitCost'] === undefined
          ? Number('unitCost' in item ? item.unitCost : item.costPrice ?? 0)
          : Number(row['unitCost']);
        if (!Number.isFinite(unitCost) || unitCost < 0) throw new Error(`Biaya per unit SKU ${sku} tidak valid.`);
        const serialNumbers = String(row['serialNumbers'] ?? '')
          .split(/[,;\n]/)
          .map((serial) => serial.trim())
          .filter(Boolean);
        if (item.trackingMode === 'serial_number' && serialNumbers.length !== quantity) {
          throw new Error(`SKU ${sku} memerlukan satu nomor seri untuk setiap unit.`);
        }
        return {
          itemType,
          itemId: item.id,
          itemName: item.name,
          sku: item.sku,
          quantity: String(quantity),
          unitCost: String(unitCost),
          lotNumber: optionalText(row['lotNumber']) ?? undefined,
          expiryDate: optionalText(row['expiryDate']) ?? undefined,
          serialNumbers,
        } satisfies InventoryDraftLine;
      }));
    }));

    forkJoin(lookups).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (lines) => {
        this.receiptLines.update((current) => [...current, ...lines]);
        this.receiptDraft.update((draft) => ({
          ...draft,
          reference: draft.reference || `OPENING-${today()}`,
        }));
        this.importingStock.set(false);
        this.successMessage.set(`${lines.length} baris stok awal ditambahkan ke penerimaan. Periksa baris lalu proses untuk menyimpan.`);
      },
      error: (error: unknown) => {
        this.importingStock.set(false);
        this.fail(error, 'Impor stok awal gagal divalidasi.');
      },
    });
  }

  protected adjust(): void {
    const draft = this.adjustmentDraft();
    this.submit(this.inventory.adjust({
      locationId: draft.locationId,
      itemType: draft.itemType,
      itemId: draft.itemId,
      direction: draft.direction,
      quantity: draft.quantity,
      unitCost: draft.unitCost || undefined,
      lotNumber: draft.lotNumber || undefined,
      expiryDate: draft.expiryDate || undefined,
      serialNumbers: this.parseSerials(draft.serials),
      reason: draft.reason,
    }), 'Permintaan penyesuaian dikirim dan menunggu persetujuan admin lain.');
  }

  protected transfer(): void {
    const draft = this.transferDraft();
    const lines = this.transferLines();
    if (!draft.fromLocationId || !draft.toLocationId || draft.fromLocationId === draft.toLocationId || !lines.length) {
      return this.errorMessage.set('Pilih dua lokasi berbeda dan tambahkan minimal satu barang.');
    }
    this.submit(this.inventory.transfer({
      fromLocationId: draft.fromLocationId,
      toLocationId: draft.toLocationId,
      lines: lines.map(({ itemName: _itemName, sku: _sku, ...line }) => line),
    }), 'Transfer stok berhasil dicatat.', () => this.transferLines.set([]));
  }

  protected addTransferLine(): void {
    const draft = this.transferDraft();
    const item = this.itemOptions().find((option) => option.id === draft.itemId);
    const quantity = Number(draft.quantity);
    if (!item || !Number.isFinite(quantity) || quantity <= 0 ||
      (draft.itemType === 'product' && !Number.isSafeInteger(quantity))) {
      this.errorMessage.set('Pilih barang dan masukkan jumlah transfer yang valid.');
      return;
    }
    if (this.transferLines().some((line) => line.itemType === draft.itemType && line.itemId === item.id)) {
      this.errorMessage.set('Barang yang sama sudah ada dalam daftar transfer.');
      return;
    }
    this.transferLines.update((lines) => [...lines, {
      itemType: draft.itemType,
      itemId: item.id,
      itemName: item.name,
      sku: item.sku,
      quantity: String(quantity),
      serialNumbers: this.parseSerials(draft.serials),
    }]);
    this.transferDraft.update((current) => ({ ...current, itemId: '', quantity: '', serials: '' }));
    this.errorMessage.set('');
  }

  protected removeTransferLine(index: number): void {
    this.transferLines.update((lines) => lines.filter((_line, lineIndex) => lineIndex !== index));
  }

  protected addStocktakeLine(): void {
    const draft = this.stocktakeDraft();
    const item = this.itemOptions().find((option) => option.id === draft.itemId);
    if (!item || !Number.isFinite(draft.countedQuantity) || draft.countedQuantity < 0 ||
      (draft.itemType === 'product' && !Number.isSafeInteger(draft.countedQuantity))) {
      this.errorMessage.set('Pilih barang dan masukkan jumlah fisik yang valid.');
      return;
    }
    if (this.stocktakeLines().some((line) => line.itemType === draft.itemType && line.itemId === item.id)) {
      this.errorMessage.set('Barang yang sama sudah ada dalam draft stock opname.');
      return;
    }
    this.stocktakeLines.update((lines) => [...lines, {
      itemType: draft.itemType,
      itemId: item.id,
      itemName: item.name,
      sku: item.sku,
      countedQuantity: draft.countedQuantity,
      serialNumbers: this.parseSerials(draft.serials),
      lotNumber: draft.lotNumber || undefined,
      expiryDate: draft.expiryDate || undefined,
    }]);
    this.stocktakeDraft.update((current) => ({
      ...current, itemId: '', countedQuantity: 0, serials: '', lotNumber: '', expiryDate: '',
    }));
    this.errorMessage.set('');
  }

  protected removeStocktakeLine(index: number): void {
    this.stocktakeLines.update((lines) => lines.filter((_line, lineIndex) => lineIndex !== index));
  }

  protected createStocktake(): void {
    const draft = this.stocktakeDraft();
    const lines = this.stocktakeLines();
    if (!draft.locationId || !lines.length) return this.errorMessage.set('Pilih lokasi dan tambahkan minimal satu barang ke draft opname.');
    this.submit(this.inventory.createStocktake({
      locationId: draft.locationId,
      countDate: draft.countDate,
      notes: draft.notes || undefined,
      lines: lines.map(({ itemName: _itemName, sku: _sku, ...line }) => line),
    }), 'Draft stock opname berhasil dibuat.', () => this.stocktakeLines.set([]));
  }

  protected postStocktake(id: string): void {
    this.submit(this.inventory.postStocktake(id), 'Permintaan posting opname dikirim dan menunggu persetujuan admin lain.');
  }

  protected saveTrackingMode(): void {
    const draft = this.trackingDraft();
    if (!draft.itemId) return this.errorMessage.set('Pilih barang yang akan diatur pelacakannya.');
    this.submit(
      this.inventory.updateTracking(draft.itemType, draft.itemId, draft.trackingMode),
      'Metode pelacakan barang berhasil diperbarui.',
    );
  }

  protected itemName(itemType: ItemType, id: string | null): string {
    if (!id) return '-';
    return this.itemNameCache[itemType].get(id) ?? id;
  }

  protected movementItem(movement: InventoryMovement): string {
    return movement.product?.name ?? movement.rawMaterial?.name ?? '-';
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

  protected lotItem(lot: InventoryLot): string {
    return lot.product?.name ?? lot.rawMaterial?.name ?? '-';
  }

  private setMissingLocations(): void {
    const first = this.locations()[0]?.id ?? '';
    this.receiptDraft.update((draft) => ({ ...draft, locationId: draft.locationId || first }));
    this.adjustmentDraft.update((draft) => ({ ...draft, locationId: draft.locationId || first }));
    this.stocktakeDraft.update((draft) => ({ ...draft, locationId: draft.locationId || first }));
    const warehouseLocations = this.locations();
    this.transferDraft.update((draft) => ({
      ...draft,
      fromLocationId: draft.fromLocationId || warehouseLocations[0]?.id || '',
      toLocationId: draft.toLocationId || warehouseLocations[1]?.id || '',
    }));
    this.locationDraft.update((draft) => ({
      ...draft,
      warehouseId: draft.warehouseId || this.warehouses()[0]?.id || '',
    }));
  }

  private loadBalances(page: number, search: string): void {
    this.loadingBalances.set(true);
    this.balanceQueries.next({ page, search });
  }

  private loadReorderAlerts(page: number): void {
    this.loadingReorder.set(true);
    const warehouseId = this.reorderWarehouseId();
    this.inventory.getReorderAlerts({
      page,
      limit: this.reorderPageSize,
      ...(warehouseId ? { warehouseId } : {}),
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (result) => {
        this.reorderAlerts.set(result.data);
        this.reorderTotal.set(result.pagination.total);
        this.reorderPage.set(page);
        this.loadingReorder.set(false);
      },
      error: (error: unknown) => {
        this.loadingReorder.set(false);
        this.errorMessage.set(apiErrorMessage(error, 'Peringatan restock gagal dimuat.'));
      },
    });
  }

  private loadSelectedReorderSetting(): void {
    const warehouseId = this.reorderWarehouseId();
    const itemId = this.reorderItemId();
    if (!warehouseId || !itemId) return;
    this.inventory.getReorderSetting({
      warehouseId,
      itemType: this.reorderItemType(),
      itemId,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (setting) => {
        this.reorderPointDraft.set(String(setting.reorderPoint));
        this.reorderQuantityDraft.set(String(setting.reorderQuantity));
      },
      error: (error: unknown) => this.fail(error, 'Pengaturan restock gagal dimuat.'),
    });
  }

  private loadItems(itemType: ItemType, page: number): void {
    const requestId = ++this.itemRequestIds[itemType];
    this.loadingItems.set(true);
    if (itemType === 'product') {
      this.productsApi.getProducts({ page, limit: this.itemPageSize })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (result) => this.applyItemPage('product', page, requestId, result.data, result.pagination.total),
          error: (error: unknown) => this.failItemPage(error, 'product', requestId),
        });
      return;
    }
    this.rawMaterialsApi.getRawMaterials({ page, limit: this.itemPageSize })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => this.applyItemPage('raw-material', page, requestId, result.data, result.pagination.total),
        error: (error: unknown) => this.failItemPage(error, 'raw-material', requestId),
      });
  }

  private applyItemPage(
    itemType: ItemType,
    page: number,
    requestId: number,
    items: InventoryItemOption[],
    total: number,
  ): void {
    if (requestId !== this.itemRequestIds[itemType]) return;
    if (itemType === 'product') {
      this.products.set(items);
      this.productPage.set(page);
      this.productTotal.set(total);
    } else {
      this.rawMaterials.set(items);
      this.rawMaterialPage.set(page);
      this.rawMaterialTotal.set(total);
    }
    this.itemNamesFromPage(itemType, items);
    this.loadingItems.set(false);
  }

  private failItemPage(error: unknown, itemType: ItemType, requestId: number): void {
    if (requestId !== this.itemRequestIds[itemType]) return;
    this.fail(error, 'Pilihan barang gagal dimuat.');
  }

  private itemNamesFromPage(itemType: ItemType, items: InventoryItemOption[]): void {
    for (const item of items) this.itemNameCache[itemType].set(item.id, item.name);
  }

  private itemTypeForTab(tab: InventoryTab): ItemType {
    if (tab === 'receipt') return this.receiptDraft().itemType;
    if (tab === 'adjustment') return this.adjustmentDraft().itemType;
    if (tab === 'transfer') return this.transferDraft().itemType;
    if (tab === 'stocktake') return this.stocktakeDraft().itemType;
    if (tab === 'stock') return this.trackingDraft().itemType;
    return this.activeItemType();
  }

  private clearActiveItemSelection(): void {
    const tab = this.activeTab();
    if (tab === 'receipt') this.receiptDraft.update((draft) => ({ ...draft, itemId: '' }));
    if (tab === 'adjustment') this.adjustmentDraft.update((draft) => ({ ...draft, itemId: '' }));
    if (tab === 'transfer') this.transferDraft.update((draft) => ({ ...draft, itemId: '' }));
    if (tab === 'stocktake') this.stocktakeDraft.update((draft) => ({ ...draft, itemId: '' }));
    if (tab === 'stock') this.trackingDraft.update((draft) => ({ ...draft, itemId: '' }));
  }

  private parseSerials(value: string): string[] {
    return value.split(/[,\n]/).map((serial) => serial.trim()).filter(Boolean);
  }

  private submit<T>(request: Observable<T>, message: string, onSuccess?: () => void): void {
    this.saving.set(true);
    this.errorMessage.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.successMessage.set(message);
        this.saving.set(false);
        onSuccess?.();
        this.load();
      },
      error: (error: unknown) => this.fail(error, 'Operasi inventory gagal.'),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.loading.set(false);
    this.loadingBalances.set(false);
    this.loadingItems.set(false);
    this.saving.set(false);
  }
}

function optionalText(value: unknown): string | null {
  const text = String(value ?? '').trim();
  return text || null;
}
