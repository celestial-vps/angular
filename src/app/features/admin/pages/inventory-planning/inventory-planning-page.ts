import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom, forkJoin, Observable } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import { InventoryWorkflowApiService } from '../../../../core/data-access/inventory-workflow-api.service';
import { VendorApiService } from '../../../../core/data-access/vendor-api.service';
import {
  InventoryAuditReport,
  InventoryAgeingReport,
  InventoryBin,
  InventoryForecastRow,
  InventoryPlanningApiService,
  InventoryReservation,
  InventoryPlanningPageResult,
  PutawayTask,
  SupplierScorecard,
} from '../../../../core/data-access/inventory-planning-api.service';
import { InventoryBalance, InventoryWarehouse } from '../../domain/models/inventory.models';
import { Vendor } from '../../domain/models/vendor.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { downloadCsv } from '../../../../shared/utils/csv-export';
import { downloadXlsx } from '../../../../shared/utils/spreadsheet';
import { printBarcodeLabels } from '../../../../shared/utils/barcode-label-print';

type PlanningSection = 'forecast' | 'reservations' | 'bins' | 'suppliers' | 'audit' | 'ageing';
type ItemType = 'product' | 'raw-material';

const today = (): string => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const dateBefore = (days: number): string => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, DecimalPipe, FormsModule, UiAdminShell, UiButton, UiFormField, UiPagination],
  selector: 'app-inventory-planning-page',
  styleUrl: './inventory-planning-page.scss',
  templateUrl: './inventory-planning-page.html',
})
export class InventoryPlanningPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly inventoryApi = inject(InventoryApiService);
  private readonly planningApi = inject(InventoryPlanningApiService);
  private readonly workflowApi = inject(InventoryWorkflowApiService);
  private readonly vendorsApi = inject(VendorApiService);
  private referencesLoaded = false;
  protected readonly vendorsLoaded = signal(false);

  protected readonly section = signal<PlanningSection>('forecast');
  protected readonly page = signal(1);
  protected readonly pageSize = 20;
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly warehouses = signal<InventoryWarehouse[]>([]);
  protected readonly vendors = signal<Vendor[]>([]);
  protected readonly balances = signal<InventoryBalance[]>([]);
  protected readonly balancePage = signal(1);
  protected readonly balanceTotal = signal(0);
  protected readonly balanceSearch = signal('');
  protected readonly forecasts = signal<InventoryForecastRow[]>([]);
  protected readonly selectedForecastItems = signal<Record<string, boolean>>({});
  protected readonly forecastPoDraft = signal({ vendorId: '', expectedDate: '' });
  protected readonly reservations = signal<InventoryReservation[]>([]);
  protected readonly bins = signal<InventoryBin[]>([]);
  protected readonly putawayTasks = signal<PutawayTask[]>([]);
  protected readonly scorecards = signal<SupplierScorecard[]>([]);
  protected readonly auditReport = signal<InventoryAuditReport | null>(null);
  protected readonly ageingReport = signal<InventoryAgeingReport | null>(null);
  protected readonly allLocations = computed(() => this.warehouses().flatMap((warehouse) =>
    (warehouse.locations ?? []).map((location) => ({ ...location, warehouseName: warehouse.name })),
  ));
  protected readonly availableBalances = computed(() => this.balances().filter((balance) => Number(balance.available) > 0));
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));
  protected readonly balancePageCount = computed(() => Math.max(1, Math.ceil(this.balanceTotal() / this.pageSize)));

  protected readonly sections: Array<{ id: PlanningSection; label: string }> = [
    { id: 'forecast', label: 'Perencanaan & Forecast' },
    { id: 'reservations', label: 'Reservasi / Backorder' },
    { id: 'bins', label: 'Bin / Putaway' },
    { id: 'suppliers', label: 'Scorecard Supplier' },
    { id: 'audit', label: 'Audit Inventory' },
    { id: 'ageing', label: 'Umur Stok' },
  ];

  protected readonly forecastDraft = signal({
    periodDays: 90,
    leadTimeDays: 14,
    safetyDays: 7,
    search: '',
    warehouseId: '',
  });
  protected readonly reservationDraft = signal({ balanceId: '', quantity: '', reference: '' });
  protected readonly binDraft = signal({ warehouseId: '', code: '', name: '', parentLocationId: '' });
  protected readonly putawayDraft = signal({
    balanceId: '', binLocationId: '', quantity: '', reference: '',
  });
  protected readonly scorecardDays = signal(90);
  protected readonly auditDraft = signal({ from: dateBefore(30), to: today(), search: '' });

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const requested = params.get('section');
      const section = this.sections.some((item) => item.id === requested)
        ? requested as PlanningSection
        : 'forecast';
      if (section === this.section()) return;
      this.section.set(section);
      this.page.set(1);
      if (this.referencesLoaded) this.load();
    });
    forkJoin({
      warehouses: this.inventoryApi.getWarehouses(),
      balances: this.inventoryApi.getBalances({ page: 1, limit: this.pageSize }),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ warehouses, balances }) => {
        this.warehouses.set(warehouses);
        this.balances.set(balances.data);
        this.balanceTotal.set(balances.pagination.total);
        this.binDraft.update((draft) => ({ ...draft, warehouseId: draft.warehouseId || warehouses[0]?.id || '' }));
        this.referencesLoaded = true;
        this.load();
      },
      error: (error: unknown) => this.fail(error, 'Referensi gudang dan saldo inventory gagal dimuat.'),
    });
    this.vendorsApi.getVendors({ page: 1, limit: 100, activeOnly: true })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (page) => {
          this.vendors.set(page.data);
          this.vendorsLoaded.set(true);
        },
        error: (error: unknown) => this.fail(error, 'Daftar supplier untuk PO forecast gagal dimuat.'),
      });
  }

  protected setSection(section: PlanningSection): void {
    this.section.set(section);
    this.page.set(1);
    this.successMessage.set('');
    void this.router.navigate(['/admin/inventory-planning', section]);
    this.load();
  }

  protected setPage(page: number): void {
    if (page < 1 || page > this.pageCount() || page === this.page()) return;
    this.page.set(page);
    this.selectedForecastItems.set({});
    this.load();
  }

  protected setBalancePage(page: number): void {
    if (page < 1 || page > this.balancePageCount() || page === this.balancePage()) return;
    this.balancePage.set(page);
    this.loadBalanceOptions();
  }

  protected setBalanceSearch(search: string): void {
    this.balanceSearch.set(search);
    this.balancePage.set(1);
    this.loadBalanceOptions();
  }

  protected forecastItemKey(row: InventoryForecastRow): string {
    return `${row.itemType}:${row.itemId}:${row.warehouseId}`;
  }

  protected toggleForecastItem(row: InventoryForecastRow, selected: boolean): void {
    this.selectedForecastItems.update((items) => ({
      ...items,
      [this.forecastItemKey(row)]: selected,
    }));
  }

  protected setForecastPoField(field: 'vendorId' | 'expectedDate', value: string): void {
    this.forecastPoDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected createForecastPurchaseOrder(): void {
    const selected = this.forecasts().filter((row) =>
      this.selectedForecastItems()[this.forecastItemKey(row)] && row.suggestedQuantity > 0,
    );
    if (!selected.length) {
      this.errorMessage.set('Pilih setidaknya satu barang dengan saran pengadaan di atas nol.');
      return;
    }
    if (!this.forecastPoDraft().vendorId) {
      this.errorMessage.set('Pilih supplier untuk draft PO.');
      return;
    }
    if (new Set(selected.map((row) => row.warehouseId)).size !== 1) {
      this.errorMessage.set('Satu draft PO hanya dapat memuat barang dari satu gudang. Saring forecast per gudang terlebih dahulu.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.workflowApi.createPurchaseOrder({
      vendorId: this.forecastPoDraft().vendorId,
      warehouseId: selected[0].warehouseId,
      ...(this.forecastPoDraft().expectedDate ? { expectedDate: this.forecastPoDraft().expectedDate } : {}),
      items: selected.map((row) => ({
        itemType: row.itemType,
        itemId: row.itemId,
        orderedQuantity: (Math.ceil(row.suggestedQuantity * 1000) / 1000).toFixed(3),
        unitCost: Number(row.unitCost).toFixed(2),
      })),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (order) => {
        this.saving.set(false);
        this.selectedForecastItems.set({});
        this.successMessage.set(`Draft PO ${order.id.slice(0, 8)} dibuat. Tinjau dan pesan melalui halaman Pengadaan / PO.`);
      },
      error: (error: unknown) => this.fail(error, 'Draft PO dari forecast gagal dibuat.'),
    });
  }

  protected load(): void {
    this.loading.set(true);
    const page = this.page();
    const query = { page, limit: this.pageSize };
    const onError = (error: unknown, fallback: string) => this.fail(error, fallback);
    switch (this.section()) {
      case 'forecast': {
        const draft = this.forecastDraft();
        this.planningApi.getForecast({
          ...query,
          ...draft,
          warehouseId: draft.warehouseId || undefined,
        }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => {
            this.forecasts.set(result.data);
            this.total.set(result.pagination.total);
            this.loading.set(false);
          },
          error: (error: unknown) => onError(error, 'Forecast inventory gagal dimuat.'),
        });
        return;
      }
      case 'reservations':
        this.planningApi.getReservations(query).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => this.setResult(result, this.reservations),
          error: (error: unknown) => onError(error, 'Reservasi inventory gagal dimuat.'),
        });
        return;
      case 'bins':
        forkJoin({
          bins: this.planningApi.getBins(query),
          tasks: this.planningApi.getPutawayTasks(query),
        }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: ({ bins, tasks }) => {
            this.bins.set(bins.data);
            this.putawayTasks.set(tasks.data);
            this.total.set(Math.max(bins.pagination.total, tasks.pagination.total));
            this.loading.set(false);
          },
          error: (error: unknown) => onError(error, 'Daftar bin atau tugas putaway gagal dimuat.'),
        });
        return;
      case 'suppliers':
        this.planningApi.getSupplierScorecards({ ...query, days: this.scorecardDays() })
          .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (result) => this.setResult(result, this.scorecards),
            error: (error: unknown) => onError(error, 'Scorecard supplier gagal dimuat.'),
          });
        return;
      case 'audit': {
        const draft = this.auditDraft();
        this.planningApi.getAuditReport({ ...query, ...draft })
          .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (result) => {
              this.auditReport.set(result);
              this.total.set(result.pagination.total);
              this.loading.set(false);
            },
            error: (error: unknown) => onError(error, 'Laporan audit inventory gagal dimuat.'),
          });
        return;
      }
      case 'ageing':
        this.planningApi.getStockAgeing({ warehouseId: this.forecastDraft().warehouseId || undefined })
          .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (result) => {
              this.ageingReport.set(result);
              this.total.set(result.data.length);
              this.loading.set(false);
            },
            error: (error: unknown) => onError(error, 'Laporan umur stok gagal dimuat.'),
          });
        return;
    }
  }

  protected setForecastField(key: keyof ReturnType<typeof this.forecastDraft>, value: string | number): void {
    this.forecastDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected setReservationField(key: keyof ReturnType<typeof this.reservationDraft>, value: string): void {
    this.reservationDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected setBinField(key: keyof ReturnType<typeof this.binDraft>, value: string): void {
    this.binDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected setPutawayField(key: keyof ReturnType<typeof this.putawayDraft>, value: string): void {
    this.putawayDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected setAuditField(key: keyof ReturnType<typeof this.auditDraft>, value: string): void {
    this.auditDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected selectedBalance(id: string): InventoryBalance | undefined {
    return this.balances().find((balance) => balance.id === id);
  }

  protected itemName(row: InventoryBalance): string {
    return `${row.sku} · ${row.name} (${row.location.code})`;
  }

  protected createReservation(): void {
    const draft = this.reservationDraft();
    const balance = this.selectedBalance(draft.balanceId);
    if (!balance || !draft.quantity) return;
    this.run(this.planningApi.createReservation({
      itemType: balance.itemType,
      itemId: balance.itemId,
      locationId: balance.location.id,
      quantity: draft.quantity,
      reference: draft.reference || undefined,
    }), 'Reservasi berhasil dicatat; stok yang tersedia langsung dikunci.');
  }

  protected createBin(): void {
    const draft = this.binDraft();
    if (!draft.warehouseId || !draft.code || !draft.name) return;
    this.run(this.planningApi.createBin({
      warehouseId: draft.warehouseId,
      code: draft.code,
      name: draft.name,
      parentLocationId: draft.parentLocationId || undefined,
    }), 'Bin berhasil dibuat.');
  }

  protected createPutawayTask(): void {
    const draft = this.putawayDraft();
    const balance = this.selectedBalance(draft.balanceId);
    if (!balance || !draft.binLocationId || !draft.quantity) return;
    this.run(this.planningApi.createPutawayTask({
      itemType: balance.itemType,
      itemId: balance.itemId,
      fromLocationId: balance.location.id,
      binLocationId: draft.binLocationId,
      quantity: draft.quantity,
      reference: draft.reference || undefined,
    }), 'Tugas putaway berhasil dibuat.');
  }

  protected allocateReservation(row: InventoryReservation): void {
    this.run(this.planningApi.allocateReservation(row.id), 'Backorder berhasil dialokasikan.');
  }

  protected releaseReservation(row: InventoryReservation): void {
    this.run(this.planningApi.releaseReservation(row.id), 'Reservasi berhasil dilepas.');
  }

  protected completePutaway(row: PutawayTask): void {
    this.run(this.planningApi.completePutawayTask(row.id), 'Putaway selesai dan stok dipindahkan ke bin.');
  }

  protected refreshWithFilters(): void {
    this.page.set(1);
    this.selectedForecastItems.set({});
    this.load();
  }

  protected async exportReport(format: 'csv' | 'xlsx'): Promise<void> {
    try {
      let filename: string;
      let sheetName: string;
      let rows: Record<string, unknown>[];

      switch (this.section()) {
        case 'forecast': {
          const draft = this.forecastDraft();
          const forecasts = await this.loadAllRows((page, limit) => this.planningApi.getForecast({
            ...draft,
            page,
            limit,
            warehouseId: draft.warehouseId || undefined,
          }));
          filename = 'inventory-forecast';
          sheetName = 'Forecast';
          rows = forecasts.map((row) => ({
            SKU: row.sku,
            Barang: row.itemName,
            Gudang: row.warehouseName,
            Tersedia: row.available,
            Terjual: row.soldQuantity,
            'Rata-rata Demand per Hari': row.averageDailyDemand,
            'Target Stok': row.targetStock,
            'Saran Pembelian': row.suggestedQuantity,
            'Biaya per Unit': row.unitCost,
            Satuan: row.unit,
          }));
          break;
        }
        case 'suppliers': {
          const scorecards = await this.loadAllRows((page, limit) =>
            this.planningApi.getSupplierScorecards({ page, limit, days: this.scorecardDays() }),
          );
          filename = 'supplier-scorecard';
          sheetName = 'Scorecard Supplier';
          rows = scorecards.map((row) => ({
            Supplier: row.vendorName,
            'Jumlah PO': row.orderCount,
            'Jumlah Dipesan': row.orderedQuantity,
            'Jumlah Diterima': row.receivedQuantity,
            'Pemenuhan (%)': row.fulfillmentRate,
            'Tepat Waktu (%)': row.onTimeRate,
            'Rata-rata Lead Time (hari)': row.averageLeadDays,
            'Jumlah Retur': row.returnCount,
            'Kuantitas Retur': row.returnQuantity,
            'Tingkat Retur (%)': row.returnRate,
            Skor: row.score,
          }));
          break;
        }
        case 'audit': {
          const draft = this.auditDraft();
          const auditRows = await this.loadAllRows((page, limit) =>
            this.planningApi.getAuditReport({ ...draft, page, limit }),
          );
          filename = `inventory-audit-${draft.from}-${draft.to}`;
          sheetName = 'Audit Inventory';
          rows = auditRows.map((row) => ({
            Waktu: row.occurredAt,
            Event: row.eventType,
            Referensi: row.reference ?? '',
            SKU: row.sku,
            Barang: row.itemName,
            Gudang: row.warehouseName,
            Lokasi: row.locationCode,
            'Perubahan Kuantitas': row.quantityDelta,
            'Perubahan Nilai (Rp)': row.valueDelta,
            Operator: row.actorName ?? '',
          }));
          break;
        }
        case 'ageing': {
          const report = await firstValueFrom(this.planningApi.getStockAgeing({ warehouseId: this.forecastDraft().warehouseId || undefined }));
          filename = 'inventory-stock-ageing';
          sheetName = 'Umur Stok';
          rows = report.data.map((row) => ({
            SKU: row.sku, Barang: row.itemName, Gudang: row.warehouseName, Lokasi: row.locationCode,
            'Kelompok Umur (hari)': row.ageBucket, Kuantitas: row.quantity,
            'Nilai Persediaan (Rp)': row.inventoryValue, 'Umur Tertua (hari)': row.oldestDays,
          }));
          break;
        }
        default:
          this.errorMessage.set('Ekspor tersedia untuk forecast, scorecard supplier, dan audit inventory.');
          return;
      }

      const extension = format === 'csv' ? 'csv' : 'xlsx';
      if (format === 'csv') {
        downloadCsv(`${filename}.${extension}`, rows);
      } else {
        await downloadXlsx(`${filename}.${extension}`, [{ name: sheetName, rows }]);
      }
    } catch (error: unknown) {
      this.fail(error, `Ekspor ${this.section()} gagal.`);
    }
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }

  protected printBinLabel(bin: InventoryBin): void {
    try {
      printBarcodeLabels([{
        title: bin.name,
        code: bin.code,
        detail: `${bin.warehouse.code} · ${bin.code}`
      }]);
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error, 'Label lokasi gudang gagal dicetak.'));
    }
  }

  private setResult<T>(result: InventoryPlanningPageResult<T>, target: WritableSignal<T[]>): void {
    target.set(result.data);
    this.total.set(result.pagination.total);
    this.loading.set(false);
  }

  private async loadAllRows<T>(
    load: (page: number, limit: number) => Observable<InventoryPlanningPageResult<T>>,
  ): Promise<T[]> {
    const limit = 100;
    const firstPage = await firstValueFrom(load(1, limit));
    const rows = [...firstPage.data];
    const pageCount = Math.ceil(firstPage.pagination.total / limit);
    for (let page = 2; page <= pageCount; page += 1) {
      const result = await firstValueFrom(load(page, limit));
      rows.push(...result.data);
    }
    return rows;
  }

  private run<T>(request: import('rxjs').Observable<T>, success: string): void {
    this.saving.set(true);
    this.errorMessage.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set(success);
        this.loadBalanceOptions();
        this.load();
      },
      error: (error: unknown) => this.fail(error, 'Aksi inventory gagal disimpan.'),
    });
  }

  private loadBalanceOptions(): void {
    this.inventoryApi.getBalances({
      page: this.balancePage(),
      limit: this.pageSize,
      search: this.balanceSearch(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.balances.set(result.data);
        this.balanceTotal.set(result.pagination.total);
      },
      error: (error: unknown) => this.fail(error, 'Pilihan saldo inventory gagal dimuat.'),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.loading.set(false);
    this.saving.set(false);
  }
}
