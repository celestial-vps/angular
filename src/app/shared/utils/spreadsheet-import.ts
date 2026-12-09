import { catchError, defer, from, map, mergeMap, Observable, of, toArray } from 'rxjs';
import { apiErrorMessage } from './api-error-message';
import { SpreadsheetRecord } from './spreadsheet';

export interface SpreadsheetImportResult {
  created: number;
  failed: number;
  failures: string[];
  failedRows: number[];
}

export interface SpreadsheetImportHistoryEntry {
  id: string;
  source: string;
  createdAt: string;
  status: 'processing' | 'completed' | 'partial';
  total: number;
  created: number;
  failed: number;
  failedRows: number[];
}

export interface SpreadsheetImportOptions {
  sourceRows?: readonly (readonly number[])[];
}

export function findDuplicateImportRows(
  rows: readonly SpreadsheetRecord[],
  keys: readonly string[],
): number[] {
  if (!keys.length) return [];
  const rowsByValue = new Map<string, number[]>();
  rows.forEach((row, index) => {
    const values = keys.map((key) => String(row[key] ?? '').trim().toLocaleLowerCase());
    if (values.some((value) => !value)) return;
    const composite = JSON.stringify(values);
    rowsByValue.set(composite, [...(rowsByValue.get(composite) ?? []), index + 2]);
  });
  return [...rowsByValue.values()].filter((rowNumbers) => rowNumbers.length > 1).flat().sort((a, b) => a - b);
}

const historyStorageKey = 'retail-pos.spreadsheet-import-history.v1';
const historyLimit = 100;

function readImportHistory(): SpreadsheetImportHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  const raw = window.localStorage.getItem(historyStorageKey);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(isImportHistoryEntry)) {
    throw new Error('Riwayat impor lokal memiliki format yang tidak valid.');
  }
  return parsed;
}

function isImportHistoryEntry(value: unknown): value is SpreadsheetImportHistoryEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return typeof entry['id'] === 'string' &&
    typeof entry['source'] === 'string' &&
    typeof entry['createdAt'] === 'string' &&
    ['processing', 'completed', 'partial'].includes(String(entry['status'])) &&
    typeof entry['total'] === 'number' &&
    typeof entry['created'] === 'number' &&
    typeof entry['failed'] === 'number' &&
    Array.isArray(entry['failedRows']) &&
    entry['failedRows'].every((row: unknown) => Number.isSafeInteger(row) && Number(row) >= 2);
}

function saveImportHistory(entries: SpreadsheetImportHistoryEntry[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(historyStorageKey, JSON.stringify(entries.slice(0, historyLimit)));
}

function beginImportHistory(total: number): string | null {
  if (typeof window === 'undefined') return null;
  const id = crypto.randomUUID();
  const entry: SpreadsheetImportHistoryEntry = {
    id,
    source: window.location.pathname,
    createdAt: new Date().toISOString(),
    status: 'processing',
    total,
    created: 0,
    failed: 0,
    failedRows: [],
  };
  saveImportHistory([entry, ...readImportHistory()]);
  return id;
}

function finishImportHistory(
  id: string | null,
  result: Pick<SpreadsheetImportResult, 'created' | 'failed' | 'failedRows'>,
): void {
  if (!id) return;
  const entries = readImportHistory();
  const index = entries.findIndex((entry) => entry.id === id);
  if (index < 0) throw new Error('Riwayat impor tidak ditemukan; periksa kembali hasil impor.');
  entries[index] = {
    ...entries[index],
    status: result.failed ? 'partial' : 'completed',
    created: result.created,
    failed: result.failed,
    failedRows: result.failedRows,
  };
  try {
    saveImportHistory(entries);
  } catch (error: unknown) {
    const reason = error instanceof Error ? ` ${error.message}` : '';
    throw new Error(`Impor selesai (${result.created} berhasil, ${result.failed} gagal), tetapi riwayat lokal gagal diperbarui. Verifikasi data sebelum mengulang.${reason}`);
  }
}

export function getSpreadsheetImportHistory(): SpreadsheetImportHistoryEntry[] {
  return readImportHistory();
}

export function importSpreadsheetRows<T>(
  rows: readonly SpreadsheetRecord[],
  create: (row: SpreadsheetRecord) => Observable<T>,
  options: SpreadsheetImportOptions = {},
): Observable<SpreadsheetImportResult> {
  return defer(() => {
    const historyId = beginImportHistory(rows.length);
    return from(rows.entries()).pipe(
      mergeMap(([index, row]) => defer(() => create(row)).pipe(
        map(() => ({ rows: options.sourceRows?.[index] ?? [index + 2], message: null as string | null })),
        catchError((error: unknown) => of({
          rows: options.sourceRows?.[index] ?? [index + 2],
          message: error instanceof Error
            ? error.message
            : apiErrorMessage(error, 'Data ditolak oleh server.'),
        })),
      ), 4),
      toArray(),
      map((results) => {
        const failures = results
          .filter((result) => result.message !== null)
          .map((result) => `Baris ${result.rows.join(', ')}: ${result.message}`);
        const result: SpreadsheetImportResult = {
          created: results.length - failures.length,
          failed: failures.length,
          failures: failures.slice(0, 10),
          failedRows: [...new Set(results
            .filter((item) => item.message !== null)
            .flatMap((item) => item.rows))].sort((a, b) => a - b),
        };
        finishImportHistory(historyId, result);
        return result;
      }),
    );
  });
}
