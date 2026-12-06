import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import {
  InventoryHistoryReport,
  InventoryWarehouse,
} from '../../domain/models/inventory.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';

const today = (): string => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const monthStart = (): string => `${today().slice(0, 7)}-01`;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, FormsModule, UiAdminShell, UiButton, UiFormField, UiPagination],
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
  protected readonly errorMessage = signal('');
  protected readonly metricsError = signal('');
  protected readonly pageCount = computed(() =>
    Math.max(1, Math.ceil((this.report()?.pagination.total ?? 0) / this.pageSize)),
  );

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
}
