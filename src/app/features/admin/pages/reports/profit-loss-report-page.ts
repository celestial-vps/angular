import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { SavedViewConfiguration } from '../../../../core/data-access/saved-views-api.service';
import { SavedViewsBar } from '../../../../shared/ui/saved-views/saved-views-bar';
import { buildPeriodConfiguration, parsePeriodConfiguration } from './report-saved-views';
import { REPORTS_REPOSITORY } from '../../application/reports-repository.token';
import { ProfitLossReport } from '../../domain/models/reports.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';
import { downloadCsv } from '../../../../shared/utils/csv-export';
import { downloadXlsx } from '../../../../shared/utils/spreadsheet';

function localDate(date = new Date()): string {
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, SavedViewsBar, UiAdminShell, UiButton, UiFormField],
  selector: 'app-profit-loss-report-page',
  styleUrl: './reports-page.scss',
  templateUrl: './profit-loss-report-page.html',
})
export class ProfitLossReportPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly reportsRepository = inject(REPORTS_REPOSITORY);
  private readonly router = inject(Router);
  protected readonly formatMoney = formatMoney;
  protected readonly fromDate = signal(
    localDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
  );
  protected readonly toDate = signal(localDate());
  protected readonly report = signal<ProfitLossReport | null>(null);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');

  protected readonly savedConfiguration = computed<SavedViewConfiguration>(() =>
    buildPeriodConfiguration({ from: this.fromDate(), to: this.toDate() }, localDate()));
  ngOnInit(): void {
    this.load();
  }
  protected applySavedView(configuration: SavedViewConfiguration): void {
    const range = parsePeriodConfiguration(configuration, localDate());
    this.fromDate.set(range.from); this.toDate.set(range.to);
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
    this.reportsRepository.getProfitLossReport(from, to).subscribe({
      next: (report) => {
        this.report.set(report);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Laporan laba rugi gagal dimuat.'));
        this.loading.set(false);
      },
    });
  }

  protected exportCsv(): void {
    const report = this.report();
    if (!report) return;
    downloadCsv(`profit-loss-${report.from}-${report.to}.csv`, this.exportRows(report));
  }

  protected async exportXlsx(): Promise<void> {
    const report = this.report();
    if (!report) return;
    try {
      await downloadXlsx(`profit-loss-${report.from}-${report.to}.xlsx`, [{
        name: 'Laba Rugi',
        rows: this.exportRows(report),
      }]);
    } catch (error: unknown) {
      this.errorMessage.set(apiErrorMessage(error, 'Ekspor Excel laporan laba rugi gagal.'));
    }
  }

  private exportRows(report: ProfitLossReport): Record<string, unknown>[] {
    return [
      { Metrik: 'Pendapatan', Nilai: report.revenue },
      { Metrik: 'HPP penjualan', Nilai: report.cogs },
      { Metrik: 'Biaya write-off', Nilai: report.writeOffs },
      { Metrik: 'Laba kotor', Nilai: report.grossProfit },
      { Metrik: 'Laba bersih', Nilai: report.netProfit },
    ];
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
