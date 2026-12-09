const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

export function formatMoney(value: number | string | null | undefined): string {
  const amount = Number(value);
  return idrFormatter.format(Number.isFinite(amount) ? amount : 0);
}
