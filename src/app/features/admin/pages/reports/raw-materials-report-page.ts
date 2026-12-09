import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { REPORTS_REPOSITORY } from '../../application/reports-repository.token';
import { RawMaterial } from '../../domain/models/raw-material.models';
import { InventoryValuationReport } from '../../domain/models/reports.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { UiSearchField } from '../../../../shared/ui/search-field/ui-search-field';
import { UiSortHeader } from '../../../../shared/ui/sort-header/ui-sort-header';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';
import { SortDirection } from '../../../../shared/models/sort.models';
import { sortRows, sortRowsBy } from '../../../../shared/utils/sort-rows';
import { downloadCsv } from '../../../../shared/utils/csv-export';
import { downloadXlsx } from '../../../../shared/utils/spreadsheet';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiAdminShell, UiButton, UiPagination, UiSearchField, UiSortHeader],
  selector: 'app-raw-materials-report-page',
  styleUrl: './reports-page.scss',
  templateUrl: './raw-materials-report-page.html',
})
export class RawMaterialsReportPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly reportsRepository = inject(REPORTS_REPOSITORY);
  private readonly router = inject(Router);
  protected readonly formatMoney = formatMoney;
  protected readonly report = signal<InventoryValuationReport<RawMaterial> | null>(null);
  protected readonly search = signal('');
  protected readonly page = signal(1);
  protected readonly sortBy = signal<'name' | 'stock' | 'unitCost' | 'value'>('name');
  protected readonly sortOrder = signal<SortDirection>('asc');
  protected readonly pageSize = 5;
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly filteredRows = computed(() => {
    const query = this.search().trim().toLocaleLowerCase('id-ID');
    return (this.report()?.data ?? []).filter((material) =>
      [material.name, material.sku, material.category]
        .join(' ')
        .toLocaleLowerCase('id-ID')
        .includes(query),
    );
  });
  protected readonly visibleRows = computed(() => {
    const start = (this.page() - 1) * this.pageSize;
    const sortBy = this.sortBy();
    const rows = sortBy === 'value'
      ? sortRowsBy(this.filteredRows(), (material) => material.stock * material.unitCost, this.sortOrder())
      : sortRows(this.filteredRows(), sortBy, this.sortOrder());
    return rows.slice(start, start + this.pageSize);
  });
  protected readonly pageCount = computed(() =>
    Math.max(1, Math.ceil(this.filteredRows().length / this.pageSize)),
  );

  ngOnInit(): void {
    this.loading.set(true);
    this.reportsRepository.getRawMaterialReport().subscribe({
      next: (report) => {
        this.report.set(report);
        this.page.set(1);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Laporan bahan baku gagal dimuat.'));
        this.loading.set(false);
      },
    });
  }

  protected searchRows(search: string): void {
    this.search.set(search);
    this.page.set(1);
  }

  protected setPage(page: number): void {
    if (page < 1 || page > this.pageCount() || page === this.page()) return;
    this.page.set(page);
  }

  protected sort(field: 'name' | 'stock' | 'unitCost' | 'value'): void {
    this.sortOrder.set(this.sortBy() === field && this.sortOrder() === 'asc' ? 'desc' : 'asc');
    this.sortBy.set(field);
    this.page.set(1);
  }

  protected exportCsv(): void {
    downloadCsv('raw-materials-report.csv', this.exportRows());
  }

  protected async exportXlsx(): Promise<void> {
    try {
      await downloadXlsx('raw-materials-report.xlsx', [{
        name: 'Bahan Baku',
        rows: this.exportRows(),
      }]);
    } catch (error: unknown) {
      this.errorMessage.set(apiErrorMessage(error, 'Ekspor Excel laporan bahan baku gagal.'));
    }
  }

  private exportRows(): Record<string, unknown>[] {
    return this.filteredRows().map((material) => ({
      SKU: material.sku,
      Bahan: material.name,
      Kategori: material.category,
      Stok: material.stock,
      Satuan: material.unit,
      'Modal / unit': material.unitCost,
      'Nilai stok': material.stock * material.unitCost,
    }));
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
}
