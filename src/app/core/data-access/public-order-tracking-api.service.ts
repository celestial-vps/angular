import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

export interface PublicOrderTracking { orderId: string; paymentStatus: string; fulfillmentType: string; fulfillmentStatus: string; carrier: string | null; shipments: Array<{ carrier: string; trackingNumber: string; status: string; shippedAt: string; deliveredAt: string | null }>; expiresAt: string; }
export interface PublicQueueEstimate { activeRegisters: number; waitingOrders: number; averageServiceMinutes: number; estimatedWaitMinutes: number | null; asOf: string; }
interface Envelope<T> { data: T; }
@Injectable({ providedIn: 'root' })
export class PublicOrderTrackingApiService {
  private readonly http = inject(HttpClient);
  createLink(saleId: string): Observable<{ url: string; expiresAt: string }> { return this.http.post<Envelope<{ url: string; expiresAt: string }>>(`/api/v1/sales/${saleId}/tracking-link`, {}).pipe(map((result) => result.data)); }
  getStatus(token: string): Observable<PublicOrderTracking> { return this.http.get<Envelope<PublicOrderTracking>>(`/api/v1/public/order-tracking/${encodeURIComponent(token)}`).pipe(map((result) => result.data)); }
  getQueueEstimate(branchId: string): Observable<PublicQueueEstimate> { return this.http.get<Envelope<PublicQueueEstimate>>(`/api/v1/public/order-tracking/queue/${encodeURIComponent(branchId)}`).pipe(map((result) => result.data)); }
}
