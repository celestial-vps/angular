export function normalizePhoneNumber(value: string): string | null {
  const input = value.trim();
  if (!input) return null;

  const digits = input.replace(/\D/g, '');
  const normalized = input.startsWith('+')
    ? digits
    : digits.startsWith('00')
      ? digits.slice(2)
      : digits.startsWith('0')
        ? `62${digits.slice(1)}`
        : digits.startsWith('62')
          ? digits
          : digits.startsWith('8')
            ? `62${digits}`
            : '';

  return /^[1-9]\d{7,14}$/.test(normalized) ? `+${normalized}` : null;
}
