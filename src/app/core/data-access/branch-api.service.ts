import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { BranchDailyClose, BranchDashboard, BranchRequest, StoreBranch } from '../../shared/models/branch.models';

interface ApiEnvelope<T> {
  message: string;
  data: T;
}

const unwrap = <T>(response: T | ApiEnvelope<T>): T =>
  typeof response === 'object' && response !== null && 'message' in response && 'data' in response
    ? (response as ApiEnvelope<T>).data
    : response as T;

@Injectable({ providedIn: 'root' })
export class BranchApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/branches';

  list(): Observable<StoreBranch[]> {
    return this.http.get<ApiEnvelope<StoreBranch[]>>(this.baseUrl).pipe(map(unwrap));
  }

  listAccessible(): Observable<StoreBranch[]> {
    return this.http.get<ApiEnvelope<StoreBranch[]>>(`${this.baseUrl}/accessible`).pipe(map(unwrap));
  }

  getDashboard(from: string, to: string, branchId?: string): Observable<BranchDashboard> {
    const params: Record<string, string> = { from, to, ...(branchId ? { branchId } : {}) };
    return this.http.get<ApiEnvelope<BranchDashboard>>(`${this.baseUrl}/dashboard`, { params }).pipe(map(unwrap));
  }

  exportDashboardCsv(from: string, to: string, branchId?: string): Observable<Blob> {
    const params: Record<string, string> = { from, to, ...(branchId ? { branchId } : {}) };
    return this.http.get(`${this.baseUrl}/dashboard/export.csv`, { params, responseType: 'blob' });
  }

  getDashboardPrintView(from: string, to: string, branchId?: string): Observable<Blob> {
    const params: Record<string, string> = { from, to, ...(branchId ? { branchId } : {}) };
    return this.http.get(`${this.baseUrl}/dashboard/print`, { params, responseType: 'blob' });
  }

  getDailyClose(branchId: string, date: string): Observable<BranchDailyClose> {
    return this.http.get<ApiEnvelope<BranchDailyClose>>(`${this.baseUrl}/${branchId}/daily-close`, { params: { date } }).pipe(map(unwrap));
  }

  closeDailyOperations(branchId: string, date: string, closingNote: string): Observable<BranchDailyClose> {
    return this.http.post<ApiEnvelope<BranchDailyClose>>(`${this.baseUrl}/${branchId}/daily-close`, { date, closingNote }).pipe(map(unwrap));
  }

  create(request: BranchRequest): Observable<StoreBranch> {
    return this.http.post<ApiEnvelope<StoreBranch>>(this.baseUrl, request).pipe(map(unwrap));
  }

  update(id: string, request: Partial<BranchRequest>): Observable<StoreBranch> {
    return this.http.patch<ApiEnvelope<StoreBranch>>(`${this.baseUrl}/${id}`, request).pipe(map(unwrap));
  }
}
