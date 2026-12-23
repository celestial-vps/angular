import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { from, map, mergeMap, Observable, of, switchMap, toArray } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { SavedViewConfiguration } from '../../../../core/data-access/saved-views-api.service';
import { SavedViewsBar } from '../../../../shared/ui/saved-views/saved-views-bar';
import { buildInventoryHistoryConfiguration, parseInventoryHistoryConfiguration } from './report-saved-views';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import {
  InventoryHistoryReport,
  InventoryHistoryRow,
  InventoryWarehouse,
} from '../../domain/models/inventory.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { downloadCsv } from '../../../../shared/utils/csv-export';
import { formatMoney } from '../../../../shared/utils/format-money';
import { downloadXlsx } from '../../../../shared/utils/spreadsheet';

const today = (): string => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const monthStart = (): string => `${today().slice(0, 7)}-01`;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, FormsModule, SavedViewsBar, UiAdminShell, UiButton, UiFormField, UiPagination],
  selector: 'app-inventory-history-report-page',
  styleUrl: './inventory-history-report-page.scss',
  templateUrl: './inventory-history-report-page.html',
})
export class InventoryHistoryReportPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly inventory = inject(InventoryApiService);
  private readonly router = inject(Router);
  protected readonly formatMoney = formatMoney;
  protected readonly warehouses = signal<InventoryWarehouse[]>([]);
  protected readonly report = signal<InventoryHistoryReport | null>(null);
  protected readonly metrics = signal<{
    pendingApprovals: number;
    draftStocktakes: number;
    expiredLots: number;
    expiringLots: number;
    inventoryValue: number;
    measuredAt: string;
  } | null>(null);
  protected readonly from = signal(monthStart());
  protected readonly to = signal(today());
  protected readonly search = signal('');
  protected readonly warehouseId = signal('');
  protected readonly deadStockDays = signal(90);
  protected readonly page = signal(1);
  protected readonly pageSize = 20;
  protected readonly loading = signal(false);
  protected readonly exporting = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly metricsError = signal('');
  protected readonly pageCount = computed(() =>
    Math.max(1, Math.ceil((this.report()?.pagination.total ?? 0) / this.pageSize)),
  );

  protected readonly savedConfiguration = computed<SavedViewConfiguration>(() => buildInventoryHistoryConfiguration({
    from: this.from(), to: this.to(), search: this.search(), warehouseId: this.warehouseId(), deadStockDays: this.deadStockDays(),
  }, today()));
  protected applySavedView(configuration: SavedViewConfiguration): void {
    const filters = parseInventoryHistoryConfiguration(configuration, today());
    const warehouses = this.warehouses();
    // A saved warehouse may have been removed or be outside this user's branches; fall back to all warehouses.
    const warehouseId = filters.warehouseId && (!warehouses.length || warehouses.some((item) => item.id === filters.warehouseId)) ? filters.warehouseId : '';
    this.from.set(filters.from); this.to.set(filters.to); this.search.set(filters.search);
    this.warehouseId.set(warehouseId); this.deadStockDays.set(filters.deadStockDays);
    this.page.set(1);
    this.load();
  }
  ngOnInit(): void {
    this.inventory.getWarehouses().subscribe({
      next: (warehouses) => this.warehouses.set(warehouses),
      error: (error: unknown) => this.errorMessage.set(
        apiErrorMessage(error, 'Daftar gudang gagal dimuat.'),
      ),
    });
    this.loadMetrics();
    this.load();
  }

  protected loadMetrics(): void {
    this.metricsError.set('');
    this.inventory.getOperationsMetrics().subscribe({
      next: (metrics) => this.metrics.set(metrics),
      error: (error: unknown) => this.metricsError.set(
        apiErrorMessage(error, 'Metrik operasional inventory gagal dimuat.'),
      ),
    });
  }

  protected updateFrom(value: string): void {
    this.from.set(value);
  }

  protected updateTo(value: string): void {
    this.to.set(value);
  }

  protected updateSearch(value: string): void {
    this.search.set(value);
  }

  protected updateWarehouse(value: string): void {
    this.warehouseId.set(value);
  }

  protected updateDeadStockDays(value: number | string): void {
    this.deadStockDays.set(Number(value));
  }

  protected load(): void {
    if (this.from() > this.to()) {
      this.errorMessage.set('Tanggal awal harus sebelum atau sama dengan tanggal akhir.');
      return;
    }
    this.loading.set(true);
    this.errorMessage.set('');
    this.inventory.getHistoryReport({
      from: this.from(),
      to: this.to(),
      page: this.page(),
      limit: this.pageSize,
      search: this.search().trim(),
      warehouseId: this.warehouseId() || undefined,
      deadStockDays: this.deadStockDays(),
    }).subscribe({
      next: (report) => {
        this.report.set(report);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Laporan inventory historis gagal dimuat.'));
        this.loading.set(false);
      },
    });
  }

  protected setPage(page: number): void {
    if (page < 1 || page > this.pageCount() || page === this.page()) return;
    this.page.set(page);
    this.load();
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

  protected itemTypeLabel(type: 'product' | 'raw-material'): string {
    return type === 'product' ? 'Produk' : 'Bahan baku';
  }

  protected exportCsv(): void {
    this.exportAll('csv');
  }

  protected exportXlsx(): void {
    this.exportAll('xlsx');
  }

  private exportAll(format: 'csv' | 'xlsx'): void {
    const report = this.report();
    if (!report || this.exporting()) return;
    this.exporting.set(true);
    this.errorMessage.set('');
    this.loadAllRows().subscribe({
      next: (rows) => {
        const filename = `inventory-report-${this.from()}-${this.to()}`;
        if (format === 'csv') {
          try {
            downloadCsv(`${filename}.csv`, this.exportRows(rows));
            this.exporting.set(false);
          } catch (error: unknown) {
            this.exporting.set(false);
            this.errorMessage.set(apiErrorMessage(error, 'Ekspor CSV laporan inventory gagal.'));
          }
          return;
        }

        void downloadXlsx(`${filename}.xlsx`, [{
          name: 'Inventory',
          rows: this.exportRows(rows),
        }]).then(
          () => this.exporting.set(false),
          (error: unknown) => {
            this.exporting.set(false);
            this.errorMessage.set(apiErrorMessage(error, 'Ekspor Excel laporan inventory gagal.'));
          },
        );
      },
      error: (error: unknown) => {
        this.exporting.set(false);
        this.errorMessage.set(apiErrorMessage(error, 'Data lengkap laporan inventory gagal dimuat untuk ekspor.'));
      },
    });
  }

  private loadAllRows(): Observable<InventoryHistoryRow[]> {
    const query = {
      from: this.from(),
      to: this.to(),
      limit: 100,
      search: this.search().trim(),
      warehouseId: this.warehouseId() || undefined,
      deadStockDays: this.deadStockDays(),
    };
    return this.inventory.getHistoryReport({ ...query, page: 1 }).pipe(
      switchMap((firstPage) => {
        const remainingPages = Array.from(
          { length: Math.max(0, Math.ceil(firstPage.pagination.total / query.limit) - 1) },
          (_, index) => index + 2,
        );
        if (!remainingPages.length) return of(firstPage.data);
        return from(remainingPages).pipe(
          mergeMap((page) => this.inventory.getHistoryReport({ ...query, page }), 4),
          toArray(),
          map((pages) => [firstPage, ...pages]
            .sort((left, right) => left.pagination.page - right.pagination.page)
            .flatMap((page) => page.data)),
        );
      }),
    );
  }

  private exportRows(rows: readonly InventoryHistoryRow[]): Record<string, unknown>[] {
    return rows.map((row) => ({
      SKU: row.sku,
      Barang: row.itemName,
      Jenis: this.itemTypeLabel(row.itemType),
      Gudang: row.warehouseName,
      Lokasi: row.locationName,
      'Qty Awal': row.openingQuantity,
      'Qty Akhir': row.closingQuantity,
      'Nilai Akhir': row.closingValue,
      'HPP Periode': row.costOfGoodsSold,
      'Umur 0-30 Hari': row.age0To30Quantity,
      'Umur 31-90 Hari': row.age31To90Quantity,
      'Umur 90+ Hari': row.ageOver90Quantity,
      'Tanpa Lot': row.untrackedAgeQuantity,
      'Hari Tanpa Mutasi': row.daysSinceLastMovement,
      Status: row.isDeadStock ? 'Dead stock' : 'Aktif',
    }));
  }
}
