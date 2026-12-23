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

/** One item of a courier rate request (weight in grams). */
export interface CarrierQuoteItem {
  name: string;
  description?: string;
  value: number;
  quantity: number;
  weightGrams: number;
}
/** A courier rate returned by the courier provider (Biteship). */
export interface CarrierRate {
  company: string;
  courier_name: string;
  courier_code?: string;
  courier_service_name: string;
  courier_service_code?: string;
  type: string;
  description?: string;
  duration?: string;
  shipment_duration_range?: string;
  shipment_duration_unit?: string;
  price: number;
}
export interface CarrierQuote { pricing?: CarrierRate[]; [key: string]: unknown }
/** Provider order payload; fields follow the Biteship order API. */
export interface CarrierShipmentPayload {
  destination_contact_name: string;
  destination_contact_phone: string;
  destination_address: string;
  destination_postal_code?: number;
  courier_company: string;
  courier_type: string;
  delivery_type: 'now' | 'scheduled';
  order_note?: string;
  items: Array<{ name: string; value: number; quantity: number; weight: number }>;
}
export interface CarrierShipmentResult {
  shipmentId: string;
  trackingId: string | null;
  trackingNumber: string | null;
  localShipmentId: string;
  status?: string;
  courier?: { company?: string; type?: string };
}
export interface CarrierTracking {
  id?: string;
  waybill_id?: string;
  status?: string;
  courier?: { company?: string; driver_name?: string; driver_phone?: string };
  history?: Array<{ note?: string; status?: string; updated_at?: string }>;
  [key: string]: unknown;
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

  quoteCarrierRates(input: { postalCode: string; couriers?: string; items: CarrierQuoteItem[] }): Observable<CarrierQuote> {
    return this.http.post<ApiEnvelope<CarrierQuote>>(`${this.base}/carriers/quote`, input).pipe(map(unwrap));
  }
  createCarrierShipment(localShipmentId: string, payload: CarrierShipmentPayload): Observable<CarrierShipmentResult> {
    return this.http.post<ApiEnvelope<CarrierShipmentResult>>(`${this.base}/carriers/shipments`, { localShipmentId, payload }).pipe(map(unwrap));
  }
  trackCarrierShipment(trackingId: string): Observable<CarrierTracking> {
    return this.http.get<ApiEnvelope<CarrierTracking>>(`${this.base}/carriers/shipments/${encodeURIComponent(trackingId)}`).pipe(map(unwrap));
  }
  cancelCarrierShipment(shipmentId: string): Observable<unknown> {
    return this.http.post<ApiEnvelope<unknown>>(`${this.base}/carriers/shipments/${encodeURIComponent(shipmentId)}/cancel`, {}).pipe(map(unwrap));
  }
  quote(input: { postalCode: string; items: Array<{ productId: string; quantity: number }> }): Observable<StoreShippingQuote> {
    return this.http.post<ApiEnvelope<StoreShippingQuote>>(`${this.base}/quote`, input).pipe(map(unwrap));
  }
}
