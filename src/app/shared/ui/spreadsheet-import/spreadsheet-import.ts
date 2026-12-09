import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { UiButton } from '../button/ui-button';
import { downloadCsv } from '../../utils/csv-export';
import {
  downloadXlsx,
  normalizeHeader,
  readSpreadsheetFile,
  SpreadsheetRecord,
  SpreadsheetValue,
} from '../../utils/spreadsheet';
import { findDuplicateImportRows } from '../../utils/spreadsheet-import';

export interface SpreadsheetImportColumn {
  key: string;
  label: string;
  required?: boolean;
  type?: 'text' | 'number' | 'date' | 'boolean';
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiButton],
  selector: 'app-spreadsheet-import',
  template: `
    <section class="spreadsheet-import" aria-labelledby="spreadsheet-import-heading">
      <div class="spreadsheet-import-heading">
        <div class="spreadsheet-heading-copy">
          <h3 id="spreadsheet-import-heading">Impor Excel / CSV</h3>
          <p>Mulai dari template agar kolom dan format data sesuai.</p>
        </div>
        <div class="spreadsheet-template-actions" aria-label="Unduh template impor">
          <button class="spreadsheet-template-card spreadsheet-template-csv" type="button" (click)="downloadTemplateCsv()">
            <span class="spreadsheet-template-icon" aria-hidden="true">CSV</span>
            <span class="spreadsheet-template-copy">
              <strong>Template CSV</strong>
              <small>Ringan untuk spreadsheet</small>
            </span>
            <svg class="spreadsheet-download-icon" aria-hidden="true" viewBox="0 0 20 20">
              <path d="M10 2.5v9m0 0 3.5-3.5M10 11.5 6.5 8M3.5 13.5v3h13v-3" />
            </svg>
          </button>
          <button class="spreadsheet-template-card spreadsheet-template-xlsx" type="button" (click)="downloadTemplateXlsx()">
            <span class="spreadsheet-template-icon" aria-hidden="true">XLSX</span>
            <span class="spreadsheet-template-copy">
              <strong>Template Excel</strong>
              <small>Siap dipakai di Excel</small>
            </span>
            <svg class="spreadsheet-download-icon" aria-hidden="true" viewBox="0 0 20 20">
              <path d="M10 2.5v9m0 0 3.5-3.5M10 11.5 6.5 8M3.5 13.5v3h13v-3" />
            </svg>
          </button>
        </div>
      </div>

      <label class="spreadsheet-file-label" for="spreadsheet-import-file">Pilih berkas .xlsx atau .csv</label>
      <input id="spreadsheet-import-file" type="file" accept=".xlsx,.csv" (change)="readFile($event)" />
      @if (filename()) { <p class="spreadsheet-file-name">{{ filename() }} · {{ rows().length }} baris siap ditinjau</p> }
      @if (errorMessage()) { <p class="spreadsheet-error" role="alert">{{ errorMessage() }}</p> }
      @if (duplicateRows().length) {
        <p class="spreadsheet-error" role="alert">Nilai duplikat pada baris {{ duplicateRows().join(', ') }}. Perbaiki berkas sebelum menyimpan.</p>
      }

      @if (previewRows().length) {
        <div class="spreadsheet-preview" aria-label="Pratinjau data yang akan diimpor">
          <table>
            <thead><tr>@for (column of columns; track column.key) { <th>{{ column.label }}</th> }</tr></thead>
            <tbody>@for (row of previewRows(); track $index) {
              <tr>@for (column of columns; track column.key) { <td>{{ displayValue(row[column.key]) }}</td> }</tr>
            }</tbody>
          </table>
        </div>
        @if (rows().length > previewRows().length) {
          <p class="spreadsheet-preview-note">Menampilkan {{ previewRows().length }} dari {{ rows().length }} baris.</p>
        }
        <app-button buttonClass="admin-primary-button" type="button" [disabled]="busy || duplicateRows().length > 0" [loading]="busy" (click)="confirmImport()">
          Impor {{ rows().length }} baris
        </app-button>
      }
    </section>
  `,
  styles: [`
    .spreadsheet-import { display: grid; gap: 14px; padding: 20px; border: 1px solid #e7e5f4; border-radius: 16px; background: linear-gradient(135deg, #fff 0%, #fbfaff 100%); box-shadow: 0 8px 24px rgb(42 35 91 / 5%); }
    .spreadsheet-import-heading { display: flex; align-items: center; justify-content: space-between; gap: 20px; }
    .spreadsheet-heading-copy { min-width: 180px; }
    .spreadsheet-import h3 { margin: 0; color: #242637; font-size: 16px; letter-spacing: -.01em; }
    .spreadsheet-import p { margin: 5px 0 0; color: #77798a; font-size: 12px; }
    .spreadsheet-template-actions { display: grid; grid-template-columns: repeat(2, minmax(210px, 1fr)); gap: 10px; }
    .spreadsheet-template-card { display: flex; min-width: 0; align-items: center; gap: 11px; padding: 10px 12px; border: 1px solid #e6e3f3; border-radius: 12px; color: #33334b; background: #fff; text-align: left; cursor: pointer; transition: transform 160ms ease, border-color 160ms ease, box-shadow 160ms ease, background 160ms ease; }
    .spreadsheet-template-card:hover { transform: translateY(-2px); border-color: #bcb4ed; background: #fdfcff; box-shadow: 0 8px 18px rgb(73 58 153 / 12%); }
    .spreadsheet-template-card:focus-visible { outline: 3px solid rgb(102 88 211 / 28%); outline-offset: 2px; }
    .spreadsheet-template-card:active { transform: translateY(0); }
    .spreadsheet-template-icon { display: grid; width: 40px; height: 40px; flex: 0 0 40px; place-items: center; border-radius: 10px; color: #fff; background: linear-gradient(145deg, #7669db, #594cb8); font-size: 10px; font-weight: 800; letter-spacing: .04em; }
    .spreadsheet-template-xlsx .spreadsheet-template-icon { background: linear-gradient(145deg, #39a77b, #21845d); }
    .spreadsheet-template-copy { display: grid; min-width: 0; gap: 3px; }
    .spreadsheet-template-copy strong { color: #303047; font-size: 12px; }
    .spreadsheet-template-copy small { color: #77798a; font-size: 10px; }
    .spreadsheet-download-icon { width: 17px; height: 17px; flex: 0 0 17px; margin-left: auto; fill: none; stroke: #7771ba; stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.7; }
    .spreadsheet-template-xlsx .spreadsheet-download-icon { stroke: #348a68; }
    .spreadsheet-file-label { color: #4b4d60; font-size: 12px; font-weight: 600; }
    .spreadsheet-import input[type="file"] { width: 100%; padding: 11px; border: 1px dashed #c9c4e8; border-radius: 10px; color: #5f5c80; background: #faf9ff; }
    .spreadsheet-file-name { overflow-wrap: anywhere; }
    .spreadsheet-error { color: #a83232 !important; }
    .spreadsheet-preview { max-width: 100%; overflow: auto; border: 1px solid #ececf2; border-radius: 8px; }
    .spreadsheet-preview table { width: 100%; border-collapse: collapse; font-size: 11px; }
    .spreadsheet-preview th, .spreadsheet-preview td { max-width: 240px; padding: 8px 10px; border-bottom: 1px solid #ececf2; text-align: left; overflow-wrap: anywhere; }
    .spreadsheet-preview th { color: #4b4967; background: #f5f4fc; font-weight: 700; }
    .spreadsheet-preview-note { font-size: 11px !important; }
    @media (max-width: 760px) {
      .spreadsheet-import-heading { align-items: stretch; flex-direction: column; }
      .spreadsheet-template-actions { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 480px) {
      .spreadsheet-import { padding: 15px; }
      .spreadsheet-template-actions { grid-template-columns: 1fr; }
    }
  `],
})
export class SpreadsheetImport {
  @Input({ required: true }) columns: readonly SpreadsheetImportColumn[] = [];
  @Input() uniqueBy: readonly string[] = [];
  @Input() busy = false;
  @Output() readonly importRows = new EventEmitter<SpreadsheetRecord[]>();

  protected readonly filename = signal('');
  protected readonly rows = signal<SpreadsheetRecord[]>([]);
  protected readonly errorMessage = signal('');
  protected readonly previewRows = signal<SpreadsheetRecord[]>([]);
  protected readonly duplicateRows = signal<number[]>([]);

  protected async readFile(event: Event): Promise<void> {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0];
    if (!file) return;
    this.errorMessage.set('');
    this.filename.set(file.name);
    this.rows.set([]);
    this.previewRows.set([]);
    this.duplicateRows.set([]);

    try {
      const table = await readSpreadsheetFile(file);
      const headerIndexes = new Map(table.headers.map((header, index) => [normalizeHeader(header), index]));
      const columnIndexes = this.columns.map((column) =>
        headerIndexes.get(normalizeHeader(column.label)) ?? headerIndexes.get(normalizeHeader(column.key)),
      );
      const missingHeaders = this.columns
        .filter((column, index) => column.required && columnIndexes[index] === undefined)
        .map((column) => column.label);
      if (missingHeaders.length) {
        throw new Error(`Kolom wajib tidak ditemukan: ${missingHeaders.join(', ')}.`);
      }
      const recognized = new Set(columnIndexes.filter((index): index is number => index !== undefined));
      const unknownHeaders = table.headers.filter((_, index) => !recognized.has(index));
      if (unknownHeaders.length) {
        throw new Error(`Kolom tidak dikenal: ${unknownHeaders.join(', ')}. Gunakan template yang disediakan.`);
      }

      const parsed = table.rows.map((cells, rowIndex) => {
        const record: SpreadsheetRecord = {};
        for (const [columnIndex, column] of this.columns.entries()) {
          const sourceIndex = columnIndexes[columnIndex];
          const cell = sourceIndex === undefined ? null : cells[sourceIndex] ?? null;
          record[column.key] = this.parseCell(cell, column, rowIndex + 2);
        }
        return record;
      });
      this.rows.set(parsed);
      this.previewRows.set(parsed.slice(0, 5));
      this.duplicateRows.set(findDuplicateImportRows(parsed, this.uniqueBy));
    } catch (error: unknown) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Berkas tidak dapat dibaca.');
    } finally {
      input.value = '';
    }
  }

  protected displayValue(value: SpreadsheetValue): string {
    return value instanceof Date ? value.toISOString().slice(0, 10) : value === null ? '' : String(value);
  }

  protected confirmImport(): void {
    const rows = this.rows();
    if (rows.length && !this.busy && !this.duplicateRows().length) {
      this.importRows.emit(rows);
      this.rows.set([]);
      this.previewRows.set([]);
      this.duplicateRows.set([]);
    }
  }

  protected downloadTemplateCsv(): void {
    try {
      const template: Record<string, string> = {};
      for (const column of this.columns) template[column.label] = '';
      downloadCsv('template-import.csv', [template]);
    } catch (error: unknown) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Template CSV gagal dibuat.');
    }
  }

  protected async downloadTemplateXlsx(): Promise<void> {
    try {
      await downloadXlsx('template-import.xlsx', [{
        name: 'Template',
        columns: this.columns.map((column) => column.label),
        rows: [],
      }]);
    } catch (error: unknown) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Template Excel gagal dibuat.');
    }
  }

  private parseCell(value: SpreadsheetValue, column: SpreadsheetImportColumn, rowNumber: number): SpreadsheetValue {
    const empty = value === null || (typeof value === 'string' && !value.trim());
    if (empty) {
      if (column.required) throw new Error(`Kolom ${column.label} wajib diisi (baris ${rowNumber}).`);
      return null;
    }

    switch (column.type ?? 'text') {
      case 'number': {
        const parsed = typeof value === 'number' ? value : Number(String(value).trim());
        if (!Number.isFinite(parsed)) throw new Error(`Kolom ${column.label} harus berupa angka (baris ${rowNumber}).`);
        return parsed;
      }
      case 'date': {
        if (value instanceof Date) return value.toISOString().slice(0, 10);
        const text = String(value).trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(Date.parse(`${text}T00:00:00`))) {
          throw new Error(`Kolom ${column.label} harus berformat YYYY-MM-DD (baris ${rowNumber}).`);
        }
        return text;
      }
      case 'boolean': {
        const text = String(value).trim().toLocaleLowerCase();
        if (['true', '1', 'yes', 'ya', 'aktif'].includes(text)) return true;
        if (['false', '0', 'no', 'tidak', 'nonaktif'].includes(text)) return false;
        throw new Error(`Kolom ${column.label} harus berisi Ya/Tidak atau true/false (baris ${rowNumber}).`);
      }
      case 'text':
        return String(value).trim();
    }
  }
}
