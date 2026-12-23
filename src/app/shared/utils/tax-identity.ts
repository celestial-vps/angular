import { TaxIdentity } from '../models/tax-identity.models';

/**
 * Mirrors nodejs-postgresql/src/utils/tax-identity.js so mistakes are shown before saving.
 * NPWP: 16 digits (or 15, legacy). NIK: 16 digits. NITKU: 22 digits = NPWP16/NIK + 6-digit branch code.
 */
export interface TaxIdentityDraft { npwp: string; nik: string; nitku: string; taxName: string; taxAddress: string; isPkp: boolean; }

export const emptyTaxIdentityDraft = (): TaxIdentityDraft => ({ npwp: '', nik: '', nitku: '', taxName: '', taxAddress: '', isPkp: false });

export const digitsOnly = (value: string): string => value.replace(/[\s.\-]/g, '');

export function taxIdentityDraftFrom(identity: Partial<TaxIdentity> | null | undefined): TaxIdentityDraft {
  return {
    npwp: identity?.npwp ?? '', nik: identity?.nik ?? '', nitku: identity?.nitku ?? '',
    taxName: identity?.taxName ?? '', taxAddress: identity?.taxAddress ?? '', isPkp: Boolean(identity?.isPkp),
  };
}

export function taxIdentityError(draft: TaxIdentityDraft): string | null {
  const npwp = digitsOnly(draft.npwp); const nik = digitsOnly(draft.nik); const nitku = digitsOnly(draft.nitku);
  if (npwp && !/^\d{15}$|^\d{16}$/.test(npwp)) return 'NPWP harus 15 digit (format lama) atau 16 digit.';
  if (nik && (!/^\d{16}$/.test(nik) || /^0+$/.test(nik))) return 'NIK harus 16 digit.';
  if (nitku) {
    if (!/^\d{22}$/.test(nitku)) return 'NITKU harus 22 digit (NPWP 16 digit + 6 digit kode tempat usaha).';
    const base = npwp.length === 16 ? npwp : nik;
    if (!base) return 'NITKU memerlukan NPWP 16 digit atau NIK.';
    if (!nitku.startsWith(base)) return 'NITKU harus diawali NPWP 16 digit atau NIK yang sama.';
  }
  if (draft.isPkp && !npwp && !nik) return 'Pengusaha Kena Pajak (PKP) wajib memiliki NPWP atau NIK.';
  return null;
}

/** Request body fields; '' tells the API to clear a value. */
export function taxIdentityRequest(draft: TaxIdentityDraft): TaxIdentity {
  return {
    npwp: digitsOnly(draft.npwp), nik: digitsOnly(draft.nik), nitku: digitsOnly(draft.nitku),
    taxName: draft.taxName.trim(), taxAddress: draft.taxAddress.trim(), isPkp: draft.isPkp,
  };
}

/** Shows a 16-digit NPWP in 4-digit groups and a legacy 15-digit NPWP as 00.000.000.0-000.000. */
export function formatTaxNumber(value: string | null | undefined): string {
  if (!value) return '';
  if (/^\d{15}$/.test(value)) return `${value.slice(0, 2)}.${value.slice(2, 5)}.${value.slice(5, 8)}.${value.slice(8, 9)}-${value.slice(9, 12)}.${value.slice(12)}`;
  return value.replace(/(\d{4})(?=\d)/g, '$1 ');
}
