import { formatMoney } from './format-money';

describe('formatMoney', () => {
  it('formats missing and invalid amounts as zero', () => {
    expect(formatMoney(null)).toBe(formatMoney(0));
    expect(formatMoney(undefined)).toBe(formatMoney(0));
    expect(formatMoney(Number.NaN)).toBe(formatMoney(0));
    expect(formatMoney(Number.POSITIVE_INFINITY)).toBe(formatMoney(0));
  });
});
