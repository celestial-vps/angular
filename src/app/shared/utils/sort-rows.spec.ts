import { sortRows } from './sort-rows';

describe('sortRows', () => {
  it('orders numeric values in either direction without mutating the source array', () => {
    const rows = [{ value: 10 }, { value: 2 }, { value: 5 }];

    expect(sortRows(rows, 'value', 'asc')).toEqual([{ value: 2 }, { value: 5 }, { value: 10 }]);
    expect(sortRows(rows, 'value', 'desc')).toEqual([{ value: 10 }, { value: 5 }, { value: 2 }]);
    expect(rows).toEqual([{ value: 10 }, { value: 2 }, { value: 5 }]);
  });
});
