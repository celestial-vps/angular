import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TaxIdentityDraft, taxIdentityError } from '../../utils/tax-identity';

/** Form section for NPWP / NIK / NITKU, used by the customer and vendor forms. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  selector: 'app-tax-identity-fields',
  template: `
    <fieldset class="tax-fields">
      <legend>Identitas pajak</legend>
      <p class="tax-hint">Diperlukan untuk e-Faktur dan pemotongan PPh. Boleh diketik dengan titik atau strip; disimpan sebagai angka.</p>
      <label [for]="idPrefix() + 'Npwp'">NPWP
        <input [id]="idPrefix() + 'Npwp'" [name]="idPrefix() + 'Npwp'" inputmode="numeric" maxlength="24" autocomplete="off"
          [ngModel]="value().npwp" (ngModelChange)="change('npwp', $event)" placeholder="16 digit" />
      </label>
      <label [for]="idPrefix() + 'Nik'">NIK
        <input [id]="idPrefix() + 'Nik'" [name]="idPrefix() + 'Nik'" inputmode="numeric" maxlength="20" autocomplete="off"
          [ngModel]="value().nik" (ngModelChange)="change('nik', $event)" placeholder="16 digit, untuk orang pribadi" />
      </label>
      <label [for]="idPrefix() + 'Nitku'">NITKU
        <input [id]="idPrefix() + 'Nitku'" [name]="idPrefix() + 'Nitku'" inputmode="numeric" maxlength="30" autocomplete="off"
          [ngModel]="value().nitku" (ngModelChange)="change('nitku', $event)" placeholder="22 digit, per tempat usaha" />
      </label>
      <label [for]="idPrefix() + 'TaxName'">Nama sesuai NPWP
        <input [id]="idPrefix() + 'TaxName'" [name]="idPrefix() + 'TaxName'" maxlength="160"
          [ngModel]="value().taxName" (ngModelChange)="change('taxName', $event)" />
      </label>
      <label class="wide" [for]="idPrefix() + 'TaxAddress'">Alamat sesuai NPWP
        <input [id]="idPrefix() + 'TaxAddress'" [name]="idPrefix() + 'TaxAddress'" maxlength="500"
          [ngModel]="value().taxAddress" (ngModelChange)="change('taxAddress', $event)" />
      </label>
      <label class="inline" [for]="idPrefix() + 'Pkp'">
        <input type="checkbox" [id]="idPrefix() + 'Pkp'" [name]="idPrefix() + 'Pkp'" [ngModel]="value().isPkp" (ngModelChange)="change('isPkp', $event)" />
        Pengusaha Kena Pajak (PKP)
      </label>
      @if (error(); as message) { <p class="tax-error" role="alert">{{ message }}</p> }
    </fieldset>
  `,
  styles: `
    .tax-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin: 0; padding: 14px 16px; border: 1px solid #e3e8f0; border-radius: 12px; }
    legend { padding: 0 6px; font-weight: 700; }
    .tax-hint, .tax-error { grid-column: 1 / -1; margin: 0; font-size: 12px; color: #68758a; }
    .tax-error { color: #ae3426; font-weight: 600; }
    label { display: grid; gap: 6px; font-size: 12px; font-weight: 600; color: #536079; }
    label.wide { grid-column: 1 / -1; }
    label.inline { display: flex; align-items: center; gap: 8px; }
    input:not([type='checkbox']) { min-height: 40px; padding: 8px 10px; border: 1px solid #d7deea; border-radius: 8px; font: inherit; color: #182235; }
  `,
})
export class TaxIdentityFields {
  readonly value = input.required<TaxIdentityDraft>();
  /** Keeps input ids unique when two forms are on one page. */
  readonly idPrefix = input('tax');
  readonly valueChange = output<TaxIdentityDraft>();
  protected readonly error = computed(() => taxIdentityError(this.value()));

  protected change<K extends keyof TaxIdentityDraft>(field: K, value: TaxIdentityDraft[K]): void {
    this.valueChange.emit({ ...this.value(), [field]: value });
  }
}
