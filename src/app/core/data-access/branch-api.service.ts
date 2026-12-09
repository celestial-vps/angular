import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { BranchRequest, StoreBranch } from '../../shared/models/branch.models';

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

  create(request: BranchRequest): Observable<StoreBranch> {
    return this.http.post<ApiEnvelope<StoreBranch>>(this.baseUrl, request).pipe(map(unwrap));
  }

  update(id: string, request: Partial<BranchRequest>): Observable<StoreBranch> {
    return this.http.patch<ApiEnvelope<StoreBranch>>(`${this.baseUrl}/${id}`, request).pipe(map(unwrap));
  }
}
