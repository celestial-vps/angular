export function serializeCsv(rows: readonly Record<string, unknown>[]): string {
  if (rows.length === 0) throw new Error('Cannot export an empty CSV report.');

  const columns = Object.keys(rows[0]);
  if (columns.length === 0) throw new Error('Cannot export CSV rows without columns.');

  const cell = (value: unknown): string => {
    let text = value === null || value === undefined
      ? ''
      : typeof value === 'string'
        ? value
        : typeof value === 'object'
          ? JSON.stringify(value) ?? ''
          : String(value);

    if (typeof value === 'string' && /^[\u0000-\u0020]*[=+\-@]/.test(text)) {
      text = `'${text}`;
    }

    return `"${text.replaceAll('"', '""')}"`;
  };
  const lines = [
    columns,
    ...rows.map((row) => columns.map((column) => row[column])),
  ].map((line) => line.map(cell).join(','));

  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadCsv(filename: string, rows: readonly Record<string, unknown>[]): void {
  const blob = new Blob([serializeCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
