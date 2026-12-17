import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export interface AuditLogEntry {
  id: string;
  userId: string | null;
  actorRole: string | null;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  method: string | null;
  path: string | null;
  statusCode: number | null;
  outcome: 'success' | 'failure' | string;
  changedFields: string[] | null;
  changeReason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
  createdAt: string;
}

export interface AuditLogPage {
  data: AuditLogEntry[];
  pagination: { page: number; limit: number; total: number };
}

export interface AuditLogFilters {
  page: number;
  limit: number;
  action?: string;
  resourceType?: string;
  outcome?: string;
  from?: string;
  to?: string;
}

@Injectable({ providedIn: 'root' })
export class AuditLogApiService {
  private readonly http = inject(HttpClient);

  list(filters: AuditLogFilters): Observable<AuditLogPage> {
    let params = new HttpParams().set('page', filters.page).set('limit', filters.limit);
    for (const key of ['action', 'resourceType', 'outcome', 'from', 'to'] as const) {
      const value = filters[key]?.trim();
      if (value) params = params.set(key, value);
    }
    return this.http.get<AuditLogPage>('/api/v1/audit-logs', { params });
  }

  export(filters: Pick<AuditLogFilters, 'from' | 'to' | 'action' | 'resourceType' | 'outcome'>): Observable<Blob> {
    let params = new HttpParams();
    for (const key of ['from', 'to', 'action', 'resourceType', 'outcome'] as const) {
      const value = filters[key]?.trim();
      if (value) params = params.set(key, value);
    }
    return this.http.get('/api/v1/audit-logs/export.csv', { params, responseType: 'blob' });
  }
}
