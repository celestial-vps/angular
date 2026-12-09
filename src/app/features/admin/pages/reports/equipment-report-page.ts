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
import { Equipment } from '../../domain/models/equipment.models';
import { InventoryValuationReport } from '../../domain/models/reports.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { UiSearchField } from '../../../../shared/ui/search-field/ui-search-field';
import { UiSortHeader } from '../../../../shared/ui/sort-header/ui-sort-header';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';
import { SortDirection } from '../../../../shared/models/sort.models';
import { sortRows } from '../../../../shared/utils/sort-rows';
import { downloadCsv } from '../../../../shared/utils/csv-export';
import { downloadXlsx } from '../../../../shared/utils/spreadsheet';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiAdminShell, UiButton, UiPagination, UiSearchField, UiSortHeader],
  selector: 'app-equipment-report-page',
  styleUrl: './reports-page.scss',
  templateUrl: './equipment-report-page.html',
})
export class EquipmentReportPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly reportsRepository = inject(REPORTS_REPOSITORY);
  private readonly router = inject(Router);
  protected readonly formatMoney = formatMoney;
  protected readonly report = signal<InventoryValuationReport<Equipment> | null>(null);
  protected readonly search = signal('');
  protected readonly page = signal(1);
  protected readonly sortBy = signal<keyof Equipment>('name');
  protected readonly sortOrder = signal<SortDirection>('asc');
  protected readonly pageSize = 5;
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly filteredRows = computed(() => {
    const query = this.search().trim().toLocaleLowerCase('id-ID');
    return (this.report()?.data ?? []).filter((item) =>
      [item.name, item.category, item.serialNumber, item.status]
        .join(' ')
        .toLocaleLowerCase('id-ID')
        .includes(query),
    );
  });
  protected readonly visibleRows = computed(() => {
    const start = (this.page() - 1) * this.pageSize;
    return sortRows(this.filteredRows(), this.sortBy(), this.sortOrder()).slice(start, start + this.pageSize);
  });
  protected readonly pageCount = computed(() =>
    Math.max(1, Math.ceil(this.filteredRows().length / this.pageSize)),
  );

  ngOnInit(): void {
    this.loading.set(true);
    this.reportsRepository.getEquipmentReport().subscribe({
      next: (report) => {
        this.report.set(report);
        this.page.set(1);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Laporan peralatan gagal dimuat.'));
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

  protected sort(field: keyof Equipment): void {
    this.sortOrder.set(this.sortBy() === field && this.sortOrder() === 'asc' ? 'desc' : 'asc');
    this.sortBy.set(field);
    this.page.set(1);
  }

  protected exportCsv(): void {
    downloadCsv('equipment-report.csv', this.exportRows());
  }

  protected async exportXlsx(): Promise<void> {
    try {
      await downloadXlsx('equipment-report.xlsx', [{
        name: 'Peralatan',
        rows: this.exportRows(),
      }]);
    } catch (error: unknown) {
      this.errorMessage.set(apiErrorMessage(error, 'Ekspor Excel laporan peralatan gagal.'));
    }
  }

  private exportRows(): Record<string, unknown>[] {
    return this.filteredRows().map((item) => ({
      Nama: item.name,
      Kategori: item.category,
      'Nomor seri': item.serialNumber ?? '',
      'Tag aset': item.assetTag ?? '',
      Status: item.status,
      'Tanggal pembelian': item.purchaseDate ?? '',
      'Nilai perolehan': item.purchaseCost,
      Lokasi: item.location ?? '',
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
