import { of, throwError } from 'rxjs';
import { findDuplicateImportRows, importSpreadsheetRows, SpreadsheetImportResult } from './spreadsheet-import';

describe('findDuplicateImportRows', () => {
  it('finds every repeated SKU row without treating case or whitespace as distinct', () => {
    expect(findDuplicateImportRows([
      { sku: 'A-1' },
      { sku: ' b-2 ' },
      { sku: 'a-1 ' },
      { sku: 'B-2' },
      { sku: 'C-3' },
    ], ['sku'])).toEqual([2, 3, 4, 5]);
  });

  it('does not flag identical values when uniqueness checking is not configured', () => {
    expect(findDuplicateImportRows([{ sku: 'A-1' }, { sku: 'A-1' }], [])).toEqual([]);
  });
});

describe('importSpreadsheetRows', () => {
  it('continues after rejected rows and reports their spreadsheet row numbers', async () => {
    const result = await new Promise<SpreadsheetImportResult>((resolve) => {
      importSpreadsheetRows(
        [{ name: 'Valid' }, { name: 'Rejected' }],
        (row) => row['name'] === 'Rejected'
          ? throwError(() => new Error('Rejected by server'))
          : of({ id: 1 }),
      ).subscribe(resolve);
    });

    expect(result).toEqual({
      created: 1,
      failed: 1,
      failures: ['Baris 3: Rejected by server'],
      failedRows: [3],
    });
  });

  it('maps grouped operations back to all original spreadsheet rows', async () => {
    const result = await new Promise<SpreadsheetImportResult>((resolve) => {
      importSpreadsheetRows(
        [{ saleId: 'sale-1' }],
        () => throwError(() => new Error('Rejected')),
        { sourceRows: [[2, 3, 5]] },
      ).subscribe(resolve);
    });

    expect(result.failedRows).toEqual([2, 3, 5]);
    expect(result.failures).toEqual(['Baris 2, 3, 5: Rejected']);
  });
});
