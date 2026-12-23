import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/auth/auth.service';
import { ACCOUNTING_REPOSITORY } from '../../application/accounting-repository.token';
import { VENDOR_REPOSITORY } from '../../application/vendor-repository.token';
import { AccountingAgingBucket, AccountingPayablesAging } from '../../domain/models/accounting.models';
import { Vendor } from '../../domain/models/vendor.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { downloadCsv } from '../../../../shared/utils/csv-export';
import { formatMoney } from '../../../../shared/utils/format-money';

const today = (): string => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};
export const BUCKET_LABELS: Record<AccountingAgingBucket, string> = {
  current: 'Belum jatuh tempo',
  '1-30': '1–30 hari',
  '31-60': '31–60 hari',
  '61-90': '61–90 hari',
  '90+': '> 90 hari',
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell],
  selector: 'app-payables-aging-page',
  templateUrl: './payables-aging-page.html',
  styleUrl: './accounting-page.scss',
  styles: `
    .aging-field { display: grid; gap: 6px; font-size: 12px; font-weight: 600; color: #536079; }
    .aging-field input, .aging-field select { min-height: 40px; padding: 8px 10px; border: 1px solid #d7deea; border-radius: 8px; font: inherit; }
    .aging-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
    .aging-card { padding: 12px 14px; border: 1px solid #e3e8f2; border-radius: 12px; background: #fff; }
    .aging-card span { display: block; font-size: 12px; color: #6b768c; }
    .aging-card strong { font-size: 16px; }
    .aging-card.overdue strong { color: #b42318; }
    .aging-overdue { color: #b42318; font-weight: 600; }
    .aging-link { padding: 0; border: 0; background: none; color: #2457c5; font: inherit; cursor: pointer; text-align: left; }
  `,
})
export class PayablesAgingPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly accounting = inject(ACCOUNTING_REPOSITORY);
  private readonly vendorsRepository = inject(VENDOR_REPOSITORY);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly formatMoney = formatMoney;
  protected readonly bucketLabels = BUCKET_LABELS;
  protected readonly asOf = signal(today());
  protected readonly vendorId = signal('');
  protected readonly vendors = signal<Vendor[]>([]);
  protected readonly report = signal<AccountingPayablesAging | null>(null);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  /** Amount already past due, i.e. everything outside the "current" bucket. */
  protected readonly overdueTotal = computed(() => {
    const data = this.report();
    if (!data) return 0;
    return data.buckets.filter((bucket) => bucket.bucket !== 'current').reduce((sum, bucket) => sum + Number(bucket.outstandingAmount), 0);
  });

  ngOnInit(): void {
    this.vendorsRepository.getVendors({ limit: 100, activeOnly: false, sortBy: 'name', sortOrder: 'asc' })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (page) => this.vendors.set(page.data),
        error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Daftar pemasok tidak dapat dimuat.')),
      });
    this.load();
  }

  protected load(): void {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(this.asOf())) { this.errorMessage.set('Pilih tanggal laporan yang valid.'); return; }
    this.loading.set(true);
    this.errorMessage.set('');
    this.accounting.getPayablesAging({ asOf: this.asOf(), vendorId: this.vendorId() || undefined })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (report) => { this.report.set(report); this.loading.set(false); },
        error: (error: unknown) => { this.loading.set(false); this.errorMessage.set(apiErrorMessage(error, 'Aging utang usaha tidak dapat dimuat.')); },
      });
  }

  protected showVendor(vendorId: string): void {
    this.vendorId.set(vendorId);
    this.load();
  }

  protected exportCsv(): void {
    const data = this.report();
    if (!data?.items.length) { this.errorMessage.set('Tidak ada tagihan untuk diekspor.'); return; }
    downloadCsv(`aging-utang-usaha-${data.asOf}.csv`, data.items.map((item) => ({
      Pemasok: item.vendorName,
      Referensi: item.reference,
      Keterangan: item.description,
      'Tanggal Tagihan': item.issueDate,
      'Jatuh Tempo': item.dueDate ?? '',
      'Hari Lewat Jatuh Tempo': item.daysPastDue,
      Kelompok: BUCKET_LABELS[item.bucket],
      Total: item.total,
      Dibayar: item.paidAmount,
      Sisa: item.outstandingAmount,
    })));
    this.successMessage.set(`${data.items.length} tagihan diekspor.`);
  }

  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }
}
