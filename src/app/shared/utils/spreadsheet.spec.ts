import { Workbook } from 'exceljs';
import { parseCsvTable, parseXlsxBuffer } from './spreadsheet';

describe('spreadsheet utilities', () => {
  it('parses quoted CSV values and removes a UTF-8 byte-order mark', () => {
    expect(parseCsvTable('\uFEFFname,note\r\n"Customer, A","said ""hello"""')).toEqual({
      headers: ['name', 'note'],
      rows: [['Customer, A', 'said "hello"']],
    });
  });

  it('rejects duplicate headers and unclosed CSV quotes', () => {
    expect(() => parseCsvTable('name,Name\nA,B')).toThrow('Judul kolom tidak boleh duplikat.');
    expect(() => parseCsvTable('name,note\nA,"unfinished')).toThrow(
      'CSV tidak valid: ada tanda kutip yang belum ditutup.',
    );
  });

  it('rejects formula cells in XLSX imports', async () => {
    const workbook = new Workbook();
    const worksheet = workbook.addWorksheet('Import');
    worksheet.addRow(['name', 'price']);
    worksheet.addRow(['Coffee', { formula: '1+1' }]);
    const bytes = await workbook.xlsx.writeBuffer();

    await expect(parseXlsxBuffer(bytes)).rejects.toThrow('Rumus Excel tidak didukung');
  });
});
