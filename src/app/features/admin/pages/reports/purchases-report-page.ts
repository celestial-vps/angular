import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { SavedViewConfiguration } from '../../../../core/data-access/saved-views-api.service';
import { SavedViewsBar } from '../../../../shared/ui/saved-views/saved-views-bar';
import { buildTableReportConfiguration, parseTableReportConfiguration, PURCHASES_REPORT_SORT_FIELDS } from './report-saved-views';
import { REPORTS_REPOSITORY } from '../../application/reports-repository.token';
import { PurchasesReport } from '../../domain/models/reports.models';
import { Purchase } from '../../domain/models/purchase.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { UiSearchField } from '../../../../shared/ui/search-field/ui-search-field';
import { UiSortHeader } from '../../../../shared/ui/sort-header/ui-sort-header';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';
import { SortDirection } from '../../../../shared/models/sort.models';
import { sortRows } from '../../../../shared/utils/sort-rows';
import { downloadCsv } from '../../../../shared/utils/csv-export';
import { downloadXlsx } from '../../../../shared/utils/spreadsheet';

function localDate(date = new Date()): string {
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, SavedViewsBar, UiAdminShell, UiButton, UiFormField, UiPagination, UiSearchField, UiSortHeader],
  selector: 'app-purchases-report-page',
  styleUrl: './reports-page.scss',
  templateUrl: './purchases-report-page.html',
})
export class PurchasesReportPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly reportsRepository = inject(REPORTS_REPOSITORY);
  private readonly router = inject(Router);
  protected readonly formatMoney = formatMoney;
  protected readonly fromDate = signal(
    localDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
  );
  protected readonly toDate = signal(localDate());
  protected readonly report = signal<PurchasesReport | null>(null);
  protected readonly search = signal('');
  protected readonly page = signal(1);
  protected readonly sortBy = signal<keyof Purchase>('purchaseDate');
  protected readonly sortOrder = signal<SortDirection>('asc');
  protected readonly pageSize = 5;
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly filteredRows = computed(() => {
    const query = this.search().trim().toLocaleLowerCase('id-ID');
    return (this.report()?.data ?? []).filter((purchase) =>
      [purchase.vendorName, purchase.invoiceNumber, purchase.id]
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

  protected readonly savedConfiguration = computed<SavedViewConfiguration>(() => buildTableReportConfiguration({
    from: this.fromDate(), to: this.toDate(), search: this.search(), sortBy: this.sortBy(), sortOrder: this.sortOrder(),
  }, localDate()));
  ngOnInit(): void {
    this.load();
  }
  protected applySavedView(configuration: SavedViewConfiguration): void {
    const filters = parseTableReportConfiguration(configuration, localDate(), PURCHASES_REPORT_SORT_FIELDS, 'purchaseDate');
    this.fromDate.set(filters.from); this.toDate.set(filters.to);
    this.search.set(filters.search); this.sortBy.set(filters.sortBy); this.sortOrder.set(filters.sortOrder);
    this.load();
  }

  protected load(): void {
    const from = this.fromDate();
    const to = this.toDate();
    if (from > to) {
      this.errorMessage.set('Tanggal awal tidak boleh melewati tanggal akhir.');
      return;
    }
    this.loading.set(true);
    this.errorMessage.set('');
    this.reportsRepository.getPurchasesReport(from, to).subscribe({
      next: (report) => {
        this.report.set(report);
        this.page.set(1);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Laporan pembelian gagal dimuat.'));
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

  protected sort(field: keyof Purchase): void {
    this.sortOrder.set(this.sortBy() === field && this.sortOrder() === 'asc' ? 'desc' : 'asc');
    this.sortBy.set(field);
    this.page.set(1);
  }

  protected exportCsv(): void {
    downloadCsv(`purchases-report-${this.fromDate()}-${this.toDate()}.csv`, this.exportRows());
  }

  protected async exportXlsx(): Promise<void> {
    try {
      await downloadXlsx(`purchases-report-${this.fromDate()}-${this.toDate()}.xlsx`, [{
        name: 'Pembelian',
        rows: this.exportRows(),
      }]);
    } catch (error: unknown) {
      this.errorMessage.set(apiErrorMessage(error, 'Ekspor Excel laporan pembelian gagal.'));
    }
  }

  private exportRows(): Record<string, unknown>[] {
    return this.filteredRows().map((purchase) => ({
      'ID Transaksi': purchase.id,
      Vendor: purchase.vendorName,
      Tanggal: purchase.purchaseDate,
      Invoice: purchase.invoiceNumber ?? '',
      'Jumlah Item': purchase.items.length,
      Total: purchase.total,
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
