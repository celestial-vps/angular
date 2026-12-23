import { emptyTaxIdentityDraft, formatTaxNumber, taxIdentityDraftFrom, taxIdentityError, taxIdentityRequest } from './tax-identity';

const NPWP16 = '0123456789012345';
const NIK = '3171012345678901';
const draft = (overrides: Partial<ReturnType<typeof emptyTaxIdentityDraft>>) => ({ ...emptyTaxIdentityDraft(), ...overrides });

describe('tax identity helpers', () => {
  it('accepts formatted numbers and a NITKU that extends the NPWP or NIK', () => {
    expect(taxIdentityError(draft({ npwp: '0123.4567.8901.2345', nitku: `${NPWP16}-000000` }))).toBeNull();
    expect(taxIdentityError(draft({ nik: NIK, nitku: `${NIK}000001` }))).toBeNull();
    expect(taxIdentityError(draft({ npwp: '01.234.567.8-901.000' }))).toBeNull();
  });

  it('matches the backend rules for invalid identities', () => {
    expect(taxIdentityError(draft({ npwp: '123' }))).toContain('NPWP');
    expect(taxIdentityError(draft({ nik: '0000000000000000' }))).toContain('NIK');
    expect(taxIdentityError(draft({ npwp: NPWP16, nitku: `${NIK}000000` }))).toContain('diawali');
    expect(taxIdentityError(draft({ nitku: `${NPWP16}000000` }))).toContain('memerlukan');
    expect(taxIdentityError(draft({ isPkp: true }))).toContain('PKP');
  });

  it('sends digits only and empty strings for cleared fields', () => {
    expect(taxIdentityRequest(draft({ npwp: '0123 4567 8901 2345', taxName: '  PT A  ' }))).toEqual({
      npwp: NPWP16, nik: '', nitku: '', taxName: 'PT A', taxAddress: '', isPkp: false,
    });
    expect(taxIdentityDraftFrom({ npwp: NPWP16, nik: null, isPkp: true }).nik).toBe('');
  });

  it('formats 15- and 16-digit NPWP for display', () => {
    expect(formatTaxNumber('012345678901000')).toBe('01.234.567.8-901.000');
    expect(formatTaxNumber(NPWP16)).toBe('0123 4567 8901 2345');
    expect(formatTaxNumber(null)).toBe('');
  });
});
