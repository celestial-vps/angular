import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  SupplierPortalResponseRecord,
  SupplierPurchaseOrderPage,
  SupplierPurchaseOrderResponse,
} from '../../shared/models/supplier-portal.models';

type ApiEnvelope<T> = T | { message: string; data: T };
const unwrap = <T>(response: ApiEnvelope<T>): T =>
  typeof response === 'object' && response !== null && 'message' in response && 'data' in response
    ? response.data
    : response as T;

@Injectable({ providedIn: 'root' })
export class SupplierPortalApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/supplier-portal';

  listPurchaseOrders(page = 1, limit = 20): Observable<SupplierPurchaseOrderPage> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http
      .get<ApiEnvelope<SupplierPurchaseOrderPage>>(`${this.baseUrl}/purchase-orders`, { params })
      .pipe(map(unwrap));
  }

  respond(
    purchaseOrderId: string,
    input: SupplierPurchaseOrderResponse,
    idempotencyKey: string,
  ): Observable<SupplierPortalResponseRecord> {
    return this.http
      .post<ApiEnvelope<SupplierPortalResponseRecord>>(
        `${this.baseUrl}/purchase-orders/${encodeURIComponent(purchaseOrderId)}/response`,
        input,
        { headers: { 'Idempotency-Key': idempotencyKey } },
      )
      .pipe(map(unwrap));
  }
}
