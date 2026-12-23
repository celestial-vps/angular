import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { ACCOUNTING_REPOSITORY } from '../../application/accounting-repository.token';
import { VENDOR_REPOSITORY } from '../../application/vendor-repository.token';
import { VatInputInvoice, VatReturnSummary } from '../../domain/models/accounting.models';
import { Vendor } from '../../domain/models/vendor.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { downloadCsv } from '../../../../shared/utils/csv-export';
import { formatMoney } from '../../../../shared/utils/format-money';
import { formatTaxNumber } from '../../../../shared/utils/tax-identity';

const currentPeriod = (): string => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 7);
};
const emptyDraft = () => ({ vendorId: '', taxInvoiceNumber: '', taxInvoiceDate: '', dpp: '', vatAmount: '', creditPeriod: '', reference: '' });

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell],
  selector: 'app-vat-return-page',
  templateUrl: './vat-return-page.html',
  styleUrl: './accounting-page.scss',
  styles: `
    .vat-field { display: grid; gap: 6px; font-size: 12px; font-weight: 600; color: #536079; }
    .vat-field input, .vat-field select { min-height: 40px; padding: 8px 10px; border: 1px solid #d7deea; border-radius: 8px; font: inherit; }
    .vat-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; align-items: end; }
    .vat-table td small { display: block; color: #7a8699; }
    .vat-result { padding: 14px 16px; border-radius: 12px; background: #f1f5ff; font-size: 15px; }
    .vat-result.underpaid { background: #fff4e5; }
    .vat-result.overpaid { background: #eaf7ef; }
  `,
})
export class VatReturnPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly accounting = inject(ACCOUNTING_REPOSITORY);
  private readonly vendorsRepository = inject(VENDOR_REPOSITORY);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly formatMoney = formatMoney;
  protected readonly formatTaxNumber = formatTaxNumber;
  protected readonly period = signal(currentPeriod());
  protected readonly summary = signal<VatReturnSummary | null>(null);
  protected readonly invoices = signal<VatInputInvoice[]>([]);
  protected readonly includeVoid = signal(false);
  protected readonly pkpVendors = signal<Vendor[]>([]);
  protected readonly draft = signal(emptyDraft());
  protected readonly voidingId = signal('');
  protected readonly voidReason = signal('');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  ngOnInit(): void {
    // Only a PKP with NPWP/NIK can issue a creditable tax invoice, so other vendors are not offered.
    this.vendorsRepository.getVendors({ limit: 100, activeOnly: true, sortBy: 'name', sortOrder: 'asc' })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (page) => this.pkpVendors.set(page.data.filter((vendor) => vendor.isPkp && (vendor.npwp || vendor.nik))),
        error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Daftar pemasok tidak dapat dimuat.')),
      });
    this.load();
  }

  protected load(): void {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(this.period())) { this.errorMessage.set('Pilih masa pajak yang valid.'); return; }
    this.loading.set(true); this.errorMessage.set('');
    forkJoin({
      summary: this.accounting.getVatReturn(this.period()),
      invoices: this.accounting.getVatInputInvoices(this.period(), this.includeVoid()),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ summary, invoices }) => { this.loading.set(false); this.summary.set(summary); this.invoices.set(invoices); },
      error: (error: unknown) => { this.loading.set(false); this.errorMessage.set(apiErrorMessage(error, 'Rekap PPN tidak dapat dimuat.')); },
    });
  }

  protected setIncludeVoid(value: boolean): void { this.includeVoid.set(value); this.load(); }
  protected update(key: keyof ReturnType<typeof emptyDraft>, value: string): void { this.draft.update((draft) => ({ ...draft, [key]: value })); }

  protected addInvoice(): void {
    const draft = this.draft();
    const number = draft.taxInvoiceNumber.replace(/[\s.\-]/g, '');
    if (!draft.vendorId || !draft.taxInvoiceDate || Number(draft.dpp) <= 0 || Number(draft.vatAmount) <= 0) {
      this.errorMessage.set('Lengkapi pemasok, tanggal faktur, DPP, dan PPN.');
      return;
    }
    if (!/^\d{16,17}$/.test(number)) { this.errorMessage.set('Nomor faktur pajak harus 16 atau 17 digit.'); return; }
    this.saving.set(true); this.errorMessage.set(''); this.successMessage.set('');
    this.accounting.createVatInputInvoice({
      vendorId: draft.vendorId, taxInvoiceNumber: number, taxInvoiceDate: draft.taxInvoiceDate,
      dpp: String(draft.dpp), vatAmount: String(draft.vatAmount),
      creditPeriod: draft.creditPeriod || null, reference: draft.reference.trim() || null,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (created) => {
        this.saving.set(false);
        this.draft.set(emptyDraft());
        this.successMessage.set(`Faktur ${created.taxInvoiceNumber} dicatat sebagai PPN masukan masa ${created.creditPeriod}.`);
        if (created.creditPeriod !== this.period()) this.period.set(created.creditPeriod);
        this.load();
      },
      error: (error: unknown) => { this.saving.set(false); this.errorMessage.set(apiErrorMessage(error, 'Faktur pajak masukan tidak dapat dicatat.')); },
    });
  }

  protected startVoid(invoice: VatInputInvoice): void { this.voidingId.set(invoice.id); this.voidReason.set(''); }
  protected confirmVoid(invoice: VatInputInvoice): void {
    if (this.voidReason().trim().length < 5) { this.errorMessage.set('Isi alasan pembatalan minimal 5 karakter.'); return; }
    this.saving.set(true); this.errorMessage.set('');
    this.accounting.voidVatInputInvoice(invoice.id, this.voidReason().trim()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.voidingId.set(''); this.successMessage.set(`Faktur ${invoice.taxInvoiceNumber} dibatalkan dari PPN masukan.`); this.load(); },
      error: (error: unknown) => { this.saving.set(false); this.errorMessage.set(apiErrorMessage(error, 'Faktur tidak dapat dibatalkan.')); },
    });
  }

  protected resultLabel(summary: VatReturnSummary): string {
    if (summary.result === 'underpaid') return `Kurang bayar ${formatMoney(summary.netVat)}`;
    if (summary.result === 'overpaid') return `Lebih bayar ${formatMoney(summary.netVat)}`;
    return 'Nihil';
  }

  protected exportCsv(): void {
    const rows = this.invoices().filter((invoice) => invoice.status === 'active');
    if (!rows.length) return;
    downloadCsv(`ppn-masukan-${this.period()}.csv`, rows.map((invoice) => ({
      'Masa Pengkreditan': invoice.creditPeriod,
      'NPWP Penjual': invoice.vendorNpwp,
      'Nama Penjual': invoice.vendorName,
      'Nomor Faktur': invoice.taxInvoiceNumber,
      'Tanggal Faktur': invoice.taxInvoiceDate,
      'DPP': invoice.dpp,
      'PPN': invoice.vatAmount,
      'Referensi': invoice.reference ?? '',
    })));
  }

  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }
}
