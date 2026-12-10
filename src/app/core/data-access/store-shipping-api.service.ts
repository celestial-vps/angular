import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

export interface StoreShippingZone {
  id: string;
  name: string;
  postalPrefix: string;
  baseFee: string;
  perKgFee: string;
  etaMinDays: number;
  etaMaxDays: number;
  active: boolean;
}

export interface StoreShippingQuote {
  zoneId: string;
  zoneName: string;
  postalCode: string;
  totalWeightKg: number;
  baseFee: string;
  perKgFee: string;
  amount: string;
  etaMinDays: number;
  etaMaxDays: number;
}

type ApiEnvelope<T> = T | { message: string; data: T };
const unwrap = <T>(value: ApiEnvelope<T>): T =>
  typeof value === 'object' && value !== null && 'message' in value && 'data' in value
    ? value.data
    : value as T;

@Injectable({ providedIn: 'root' })
export class StoreShippingApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/store-shipping';

  listZones(): Observable<StoreShippingZone[]> {
    return this.http.get<ApiEnvelope<StoreShippingZone[]>>(`${this.base}/zones`).pipe(map(unwrap));
  }

  createZone(input: Omit<StoreShippingZone, 'id'>): Observable<StoreShippingZone> {
    return this.http.post<ApiEnvelope<StoreShippingZone>>(`${this.base}/zones`, input).pipe(map(unwrap));
  }

  updateZone(id: string, input: Omit<StoreShippingZone, 'id'>): Observable<StoreShippingZone> {
    return this.http.put<ApiEnvelope<StoreShippingZone>>(`${this.base}/zones/${id}`, input).pipe(map(unwrap));
  }

  quote(input: { postalCode: string; items: Array<{ productId: string; quantity: number }> }): Observable<StoreShippingQuote> {
    return this.http.post<ApiEnvelope<StoreShippingQuote>>(`${this.base}/quote`, input).pipe(map(unwrap));
  }
}
