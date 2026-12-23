/** Taxpayer identity of a customer or vendor, as stored by the API (numbers are digits only). */
export interface TaxIdentity {
  npwp: string | null;
  nik: string | null;
  nitku: string | null;
  taxName: string | null;
  taxAddress: string | null;
  isPkp: boolean;
}
