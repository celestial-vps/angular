export type SpreadsheetValue = string | number | boolean | Date | null;
export type SpreadsheetRecord = Record<string, SpreadsheetValue>;

export interface SpreadsheetTable {
  headers: string[];
  rows: SpreadsheetValue[][];
}

export interface SpreadsheetSheet {
  name: string;
  rows: readonly Record<string, unknown>[];
  columns?: readonly string[];
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_ROWS = 1000;

export function parseCsvTable(content: string): SpreadsheetTable {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  const text = content.replace(/^\uFEFF/, '');

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        value += character;
      }
      continue;
    }

    if (character === '"' && value.length === 0) {
      quoted = true;
    } else if (character === ',') {
      row.push(value);
      value = '';
    } else if (character === '\n' || character === '\r') {
      row.push(value);
      rows.push(row);
      row = [];
      value = '';
      if (character === '\r' && text[index + 1] === '\n') index += 1;
    } else {
      value += character;
    }
  }

  if (quoted) throw new Error('CSV tidak valid: ada tanda kutip yang belum ditutup.');
  if (value.length > 0 || row.length > 0) {
    row.push(value);
    rows.push(row);
  }
  return normalizeTable(rows);
}

export async function readSpreadsheetFile(file: File): Promise<SpreadsheetTable> {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (file.size === 0) throw new Error('Berkas kosong.');
  if (file.size > MAX_FILE_BYTES) throw new Error('Ukuran berkas maksimal 10 MiB.');

  if (extension === 'csv') return parseCsvTable(await file.text());
  if (extension !== 'xlsx') throw new Error('Pilih berkas .xlsx atau .csv.');

  return parseXlsxBuffer(await file.arrayBuffer());
}

export async function parseXlsxBuffer(buffer: ArrayBuffer): Promise<SpreadsheetTable> {
  const { Workbook } = await import('exceljs');
  const workbook = new Workbook();
  await workbook.xlsx.load(buffer);
  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new Error('Berkas Excel tidak memiliki lembar kerja.');
  if (worksheet.rowCount > MAX_ROWS + 1) throw new Error('Berkas maksimal berisi 1.000 baris data.');

  const rows: SpreadsheetValue[][] = [];
  worksheet.eachRow({ includeEmpty: false }, (excelRow) => {
    const values: SpreadsheetValue[] = [];
    for (let column = 1; column <= worksheet.columnCount; column += 1) {
      const cell = excelRow.getCell(column);
      const cellValue = cell.value;
      if (cell.formula || (cellValue && typeof cellValue === 'object' && 'formula' in cellValue)) {
        throw new Error(`Rumus Excel tidak didukung (baris ${excelRow.number}, kolom ${column}).`);
      }
      if (cellValue instanceof Date) {
        values.push(cellValue);
      } else if (typeof cellValue === 'string' || typeof cellValue === 'number' || typeof cellValue === 'boolean') {
        values.push(cellValue);
      } else if (cellValue === null || cellValue === undefined) {
        values.push(null);
      } else if (typeof cellValue === 'object' && 'text' in cellValue && typeof cellValue.text === 'string') {
        values.push(cellValue.text);
      } else {
        throw new Error(`Tipe sel Excel tidak didukung (baris ${excelRow.number}, kolom ${column}).`);
      }
    }
    rows.push(values);
  });
  return normalizeTable(rows);
}

export async function createXlsxBuffer(sheets: readonly SpreadsheetSheet[]): Promise<Uint8Array> {
  if (sheets.length === 0) throw new Error('Tidak ada data laporan untuk diekspor.');

  const { Workbook } = await import('exceljs');
  const workbook = new Workbook();
  workbook.creator = 'Retail POS';
  const usedNames = new Set<string>();

  for (const sheet of sheets) {
    const columns = sheet.columns?.length
      ? [...sheet.columns]
      : Object.keys(sheet.rows[0] ?? {});
    if (columns.length === 0) throw new Error(`Laporan "${sheet.name}" tidak memiliki kolom.`);

    const baseName = sheet.name.replace(/[\\/*?:[\]]/g, ' ').trim().slice(0, 31) || 'Laporan';
    let name = baseName;
    let suffix = 2;
    while (usedNames.has(name.toLocaleLowerCase())) {
      const ending = ` ${suffix}`;
      name = `${baseName.slice(0, 31 - ending.length)}${ending}`;
      suffix += 1;
    }
    usedNames.add(name.toLocaleLowerCase());

    const worksheet = workbook.addWorksheet(name);
    worksheet.addRow(columns);
    for (const row of sheet.rows) {
      worksheet.addRow(columns.map((column) => spreadsheetCell(row[column])));
    }
    worksheet.columns = columns.map((column, index) => ({
      key: String(index),
      width: Math.min(42, Math.max(14, column.length + 2)),
    }));
    worksheet.views = [{ state: 'frozen', ySplit: 1 }];
    worksheet.autoFilter = {
      from: 'A1',
      to: `${columnName(columns.length)}1`,
    };
    const header = worksheet.getRow(1);
    header.height = 24;
    header.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6658D3' } };
      cell.alignment = { vertical: 'middle' };
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}

export async function downloadXlsx(filename: string, sheets: readonly SpreadsheetSheet[]): Promise<void> {
  const buffer = await createXlsxBuffer(sheets);
  const arrayBuffer = new ArrayBuffer(buffer.byteLength);
  new Uint8Array(arrayBuffer).set(buffer);
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function normalizeTable(input: readonly (readonly SpreadsheetValue[])[]): SpreadsheetTable {
  const nonEmptyRows = input.filter((row) => row.some((value) => value !== null && String(value).trim() !== ''));
  if (nonEmptyRows.length < 2) throw new Error('Berkas harus memiliki judul kolom dan minimal satu baris data.');

  const headers = nonEmptyRows[0].map((value) => String(value ?? '').trim());
  if (headers.some((header) => !header)) throw new Error('Semua kolom harus memiliki judul.');
  const normalizedHeaders = headers.map(normalizeHeader);
  if (new Set(normalizedHeaders).size !== normalizedHeaders.length) {
    throw new Error('Judul kolom tidak boleh duplikat.');
  }

  const rows = nonEmptyRows.slice(1).map((cells, rowIndex) => {
    if (cells.length > headers.length && cells.slice(headers.length).some((value) => value !== null && String(value).trim() !== '')) {
      throw new Error(`Jumlah kolom pada baris ${rowIndex + 2} melebihi judul kolom.`);
    }
    return headers.map((_, columnIndex) => cells[columnIndex] ?? null);
  });
  if (rows.length > MAX_ROWS) throw new Error('Berkas maksimal berisi 1.000 baris data.');
  return { headers, rows };
}

export function normalizeHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[\s_-]+/g, '');
}

function spreadsheetCell(value: unknown): string | number | boolean | Date {
  if (value === null || value === undefined) return '';
  if (value instanceof Date || typeof value === 'number' || typeof value === 'boolean') return value;
  const text = typeof value === 'string' ? value : JSON.stringify(value) ?? String(value);
  return /^[\u0000-\u0020]*[=+\-@]/.test(text) ? `'${text}` : text;
}

function columnName(column: number): string {
  let value = column;
  let result = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
}
