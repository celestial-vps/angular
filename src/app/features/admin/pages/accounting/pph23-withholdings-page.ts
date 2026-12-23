import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/auth/auth.service';
import { ACCOUNTING_REPOSITORY } from '../../application/accounting-repository.token';
import { AccountingWithholding, AccountingWithholdingRegister } from '../../domain/models/accounting.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { downloadCsv } from '../../../../shared/utils/csv-export';
import { formatMoney } from '../../../../shared/utils/format-money';
import { categoryLabel } from '../../../../shared/utils/pph23';
import { formatTaxNumber } from '../../../../shared/utils/tax-identity';

const currentPeriod = (): string => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 7);
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell],
  selector: 'app-pph23-withholdings-page',
  templateUrl: './pph23-withholdings-page.html',
  styleUrl: './accounting-page.scss',
  styles: `
    .pph-field { display: grid; gap: 6px; font-size: 12px; font-weight: 600; color: #536079; }
    .pph-field input { min-height: 40px; padding: 8px 10px; border: 1px solid #d7deea; border-radius: 8px; font: inherit; }
    td small { display: block; color: #7a8699; }
    td input { min-width: 11rem; min-height: 34px; padding: 6px 8px; border: 1px solid #d7deea; border-radius: 8px; font: inherit; }
  `,
})
export class Pph23WithholdingsPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly accounting = inject(ACCOUNTING_REPOSITORY);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly formatMoney = formatMoney;
  protected readonly formatTaxNumber = formatTaxNumber;
  protected readonly categoryLabel = categoryLabel;
  protected readonly period = signal(currentPeriod());
  protected readonly register = signal<AccountingWithholdingRegister | null>(null);
  protected readonly certificateDrafts = signal<Record<string, string>>({});
  protected readonly savingId = signal('');
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  ngOnInit(): void { this.load(); }

  protected load(): void {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(this.period())) { this.errorMessage.set('Pilih masa pajak yang valid.'); return; }
    this.loading.set(true); this.errorMessage.set('');
    this.accounting.getTaxWithholdings(this.period()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (register) => {
        this.loading.set(false); this.register.set(register);
        this.certificateDrafts.set(Object.fromEntries(register.data.map((row) => [row.id, row.certificateNumber ?? ''])));
      },
      error: (error: unknown) => { this.loading.set(false); this.errorMessage.set(apiErrorMessage(error, 'Data PPh 23 tidak dapat dimuat.')); },
    });
  }

  protected updateCertificate(id: string, value: string): void {
    this.certificateDrafts.update((drafts) => ({ ...drafts, [id]: value }));
  }
  protected certificateChanged(row: AccountingWithholding): boolean {
    return (this.certificateDrafts()[row.id] ?? '').trim() !== (row.certificateNumber ?? '');
  }
  protected saveCertificate(row: AccountingWithholding): void {
    const value = (this.certificateDrafts()[row.id] ?? '').trim();
    this.savingId.set(row.id); this.errorMessage.set(''); this.successMessage.set('');
    this.accounting.setWithholdingCertificate(row.id, value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.savingId.set('');
        this.register.update((register) => register && {
          ...register,
          data: register.data.map((item) => item.id === row.id ? { ...item, certificateNumber: saved.certificateNumber } : item),
          summary: {
            ...register.summary,
            withoutCertificate: register.data.filter((item) => !(item.id === row.id ? saved.certificateNumber : item.certificateNumber)).length,
          },
        });
        this.successMessage.set(saved.certificateNumber ? `Nomor bukti potong ${saved.certificateNumber} disimpan.` : 'Nomor bukti potong dihapus.');
      },
      error: (error: unknown) => { this.savingId.set(''); this.errorMessage.set(apiErrorMessage(error, 'Nomor bukti potong tidak dapat disimpan.')); },
    });
  }

  /** Columns follow the data needed to prepare a bukti potong in e-Bupot Unifikasi. */
  protected exportCsv(): void {
    const register = this.register();
    if (!register?.data.length) return;
    downloadCsv(`pph23-${register.period}.csv`, register.data.map((row) => ({
      'Masa Pajak': row.taxPeriod,
      'Tanggal Pemotongan': row.withheldAt,
      'NPWP/NIK Penerima': row.vendorNpwp ?? '',
      'NITKU Penerima': row.vendorNitku ?? '',
      'Nama Penerima': row.vendorTaxName,
      'Kode Objek Pajak': row.objectCode ?? '',
      'Jenis Objek': categoryLabel(row.category),
      'DPP': row.baseAmount,
      'Tarif (%)': row.rate,
      'PPh 23': row.amount,
      'Tanpa NPWP': row.withoutTaxId ? 'Ya' : 'Tidak',
      'Referensi Tagihan': row.invoiceReference,
      'Nomor Bukti Potong': row.certificateNumber ?? '',
    })));
  }

  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }
}
