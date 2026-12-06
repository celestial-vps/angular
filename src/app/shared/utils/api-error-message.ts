import { HttpErrorResponse } from '@angular/common/http';

function messageFrom(value: unknown): string | null {
  if (typeof value === 'string') return value.trim() || null;
  if (Array.isArray(value)) {
    const messages = value.map(messageFrom).filter((message): message is string => !!message);
    return messages.length ? messages.join('; ') : null;
  }
  if (!value || typeof value !== 'object') return null;

  const record = value as Record<string, unknown>;
  for (const key of ['message', 'details', 'errors', 'error']) {
    if (key in record) {
      const message = messageFrom(record[key]);
      if (message) return message;
    }
  }

  const fields = Object.entries(record)
    .map(([field, detail]) => {
      const message = messageFrom(detail);
      return message ? `${field}: ${message}` : null;
    })
    .filter((message): message is string => !!message);
  return fields.length ? fields.join('; ') : null;
}

export function apiErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;

  return messageFrom(error.error) ?? fallback;
}
