import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  ReturnableSale,
  CustomerReturnRequestPage,
  CustomerReturnRequestRecord,
  SalesReturn,
  SalesExchange,
  SalesExchangeRequest,
  SalesReturnPage,
  SalesReturnRequest,
} from '../../features/admin/domain/models/sales-return.models';

type ApiEnvelope<T> = T | { message: string; data: T };
const unwrap = <T>(response: ApiEnvelope<T>): T =>
  typeof response === 'object' && response !== null && 'message' in response && 'data' in response
    ? response.data
    : response as T;

@Injectable({ providedIn: 'root' })
export class SalesReturnApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/sales-returns';

  getReturnableSale(saleId: string): Observable<ReturnableSale> {
    return this.http
      .get<ApiEnvelope<ReturnableSale>>(`${this.baseUrl}/sales/${encodeURIComponent(saleId)}`)
      .pipe(map(unwrap));
  }

  list(query: { page: number; limit: number; search?: string }): Observable<SalesReturnPage> {
    let params = new HttpParams().set('page', query.page).set('limit', query.limit);
    if (query.search?.trim()) params = params.set('search', query.search.trim());
    return this.http
      .get<ApiEnvelope<SalesReturnPage>>(this.baseUrl, { params })
      .pipe(map(unwrap));
  }

  create(saleId: string, input: SalesReturnRequest, idempotencyKey: string): Observable<SalesReturn> {
    return this.http
      .post<ApiEnvelope<SalesReturn>>(`${this.baseUrl}/sales/${encodeURIComponent(saleId)}`, input, {
        headers: { 'Idempotency-Key': idempotencyKey },
      })
      .pipe(map(unwrap));
  }

  createExchange(saleId: string, input: SalesExchangeRequest, idempotencyKey: string): Observable<SalesExchange> {
    return this.http
      .post<ApiEnvelope<SalesExchange>>(`${this.baseUrl}/sales/${encodeURIComponent(saleId)}/exchanges`, input, {
        headers: { 'Idempotency-Key': idempotencyKey },
      })
      .pipe(map(unwrap));
  }

  createCustomerRequest(saleId: string, input: SalesReturnRequest, idempotencyKey: string): Observable<CustomerReturnRequestRecord> {
    return this.http
      .post<ApiEnvelope<CustomerReturnRequestRecord>>(`${this.baseUrl}/requests/sales/${encodeURIComponent(saleId)}`, input, {
        headers: { 'Idempotency-Key': idempotencyKey },
      })
      .pipe(map(unwrap));
  }

  getMyCustomerRequests(): Observable<CustomerReturnRequestPage> {
    return this.http
      .get<ApiEnvelope<CustomerReturnRequestPage>>(`${this.baseUrl}/requests/mine`)
      .pipe(map(unwrap));
  }

  listCustomerRequests(query: { page: number; limit: number; status?: string }): Observable<CustomerReturnRequestPage> {
    let params = new HttpParams().set('page', query.page).set('limit', query.limit);
    if (query.status && query.status !== 'all') params = params.set('status', query.status);
    return this.http
      .get<ApiEnvelope<CustomerReturnRequestPage>>(`${this.baseUrl}/requests`, { params })
      .pipe(map(unwrap));
  }

  reviewCustomerRequest(
    requestId: string,
    decision: { status: 'approved' | 'rejected'; decisionNote?: string },
  ): Observable<CustomerReturnRequestRecord> {
    return this.http
      .patch<ApiEnvelope<CustomerReturnRequestRecord>>(`${this.baseUrl}/requests/${encodeURIComponent(requestId)}`, decision)
      .pipe(map(unwrap));
  }

  getCustomerReturnableSale(saleId: string): Observable<ReturnableSale> {
    return this.http
      .get<ApiEnvelope<ReturnableSale>>(`${this.baseUrl}/sales/${encodeURIComponent(saleId)}`)
      .pipe(map(unwrap));
  }
}
