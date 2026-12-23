/** Mirrors nodejs-postgresql/src/utils/pph23.js; the backend result is authoritative. */
export type Pph23Category = 'services' | 'rent' | 'dividend' | 'interest' | 'royalty' | 'prize';

export const PPH23_CATEGORY_OPTIONS: ReadonlyArray<{ value: Pph23Category; label: string; rate: number }> = [
  { value: 'services', label: 'Imbalan jasa (teknik, manajemen, konsultan, jasa lain)', rate: 2 },
  { value: 'rent', label: 'Sewa harta selain tanah/bangunan', rate: 2 },
  { value: 'dividend', label: 'Dividen', rate: 15 },
  { value: 'interest', label: 'Bunga', rate: 15 },
  { value: 'royalty', label: 'Royalti', rate: 15 },
  { value: 'prize', label: 'Hadiah, penghargaan, bonus', rate: 15 },
];

/** Estimate shown before saving, assuming the vendor has an NPWP/NIK (the rate doubles otherwise). */
export function estimatePph23(category: Pph23Category, baseAmount: number): { rate: number; amount: number } {
  const rate = PPH23_CATEGORY_OPTIONS.find((option) => option.value === category)?.rate ?? 0;
  const amount = Number.isFinite(baseAmount) && baseAmount > 0 ? Math.floor((baseAmount * rate) / 100) : 0;
  return { rate, amount };
}

export const categoryLabel = (category: string): string =>
  PPH23_CATEGORY_OPTIONS.find((option) => option.value === category)?.label ?? category;
