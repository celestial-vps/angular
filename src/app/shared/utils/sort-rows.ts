import { SortDirection } from '../models/sort.models';

export function sortRows<T>(rows: readonly T[], field: keyof T, direction: SortDirection): T[] {
  return sortRowsBy(rows, (row) => row[field], direction);
}

export function sortRowsBy<T>(
  rows: readonly T[],
  valueOf: (row: T) => unknown,
  direction: SortDirection,
): T[] {
  const multiplier = direction === 'asc' ? 1 : -1;
  return [...rows].sort((left, right) => {
    const a = valueOf(left);
    const b = valueOf(right);
    if (a == null || b == null) {
      if (a == null && b == null) return 0;
      return a == null ? 1 : -1;
    }
    if (typeof a === 'number' && typeof b === 'number') return (a - b) * multiplier;
    if (typeof a === 'boolean' && typeof b === 'boolean') {
      return (Number(a) - Number(b)) * multiplier;
    }
    return String(a).localeCompare(String(b), 'id-ID', {
      numeric: true,
      sensitivity: 'base',
    }) * multiplier;
  });
}
