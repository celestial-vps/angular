import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

export interface InventoryPlanningPageResult<T> {
  data: T[];
  pagination: { page: number; limit: number; total: number };
}

export interface InventoryForecastRow {
  itemType: 'product' | 'raw-material';
  itemId: string;
  itemName: string;
  sku: string;
  unit: string;
  unitCost: number;
  warehouseId: string;
  warehouseName: string;
  onHand: number;
  reserved: number;
  available: number;
  soldQuantity: number;
  averageDailyDemand: number;
  targetStock: number;
  suggestedQuantity: number;
}

export interface InventoryReservation {
  id: string;
  itemType: 'product' | 'raw-material';
  quantity: string;
  status: 'reserved' | 'backordered' | 'released' | 'expired' | 'checkout' | 'fulfilled';
  reference: string | null;
  createdAt: string;
  expiresAt: string | null;
  product?: { name: string; sku: string; unit: string } | null;
  rawMaterial?: { name: string; sku: string; unit: string } | null;
  location: { code: string; name: string; warehouse?: { name: string } };
}

export interface InventoryBin {
  id: string;
  warehouseId: string;
  code: string;
  name: string;
  warehouse: { id: string; code: string; name: string };
  parentLocation?: { id: string; code: string; name: string } | null;
}

export interface PutawayTask {
  id: string;
  itemType: 'product' | 'raw-material';
  quantity: string;
  status: 'pending' | 'completed' | 'cancelled';
  reference: string | null;
  product?: { name: string; sku: string; unit: string } | null;
  rawMaterial?: { name: string; sku: string; unit: string } | null;
  sourceLocation: { code: string; name: string };
  binLocation: { code: string; name: string };
}

export interface SupplierScorecard {
  vendorId: string;
  vendorName: string;
  orderCount: number;
  orderedQuantity: number;
  receivedQuantity: number;
  fulfillmentRate: number;
  onTimeRate: number;
  averageLeadDays: number;
  returnCount: number;
  returnQuantity: number;
  returnRate: number;
  score: number;
}

export interface InventoryAuditRow {
  eventId: string;
  eventType: string;
  reference: string | null;
  occurredAt: string;
  itemName: string;
  sku: string;
  locationCode: string;
  warehouseName: string;
  quantityDelta: number;
  valueDelta: number;
  actorName: string | null;
}

export interface InventoryAuditReport {
  from: string;
  to: string;
  summary: {
    eventCount: number;
    absoluteQuantityDelta: number;
    absoluteValueDelta: number;
    stocktakeLineCount: number;
    writeoffLineCount: number;
  };
  data: InventoryAuditRow[];
  pagination: { page: number; limit: number; total: number };
}

export interface InventoryAgeingRow {
  itemType: 'product' | 'raw-material'; itemId: string; sku: string; itemName: string;
  warehouseId: string; warehouseName: string; locationId: string; locationCode: string;
  locationName: string; ageBucket: '0-30' | '31-60' | '61-90' | '90+';
  quantity: number; inventoryValue: number; youngestDays: number; oldestDays: number;
}
export interface InventoryAgeingReport {
  summary: Array<{ ageBucket: string; quantity: number; inventoryValue: number; lineCount: number }>;
  data: InventoryAgeingRow[];
}

type ApiEnvelope<T> = T | { message: string; data: T };
const unwrap = <T>(response: ApiEnvelope<T>): T =>
  typeof response === 'object' && response !== null && 'message' in response && 'data' in response
    ? response.data
    : response as T;

/** Capacity utilisation of a warehouse or bin: on-hand stock against the configured capacity. */
export interface InventoryCapacityRow {
  scope: 'warehouse' | 'bin';
  resourceId: string;
  code: string;
  name: string;
  warehouseId: string;
  branchId: string | null;
  /** null when no capacity is configured; utilisation is then unknown. */
  capacityQuantity: number | null;
  usedQuantity: number;
  utilizationPercent: number | null;
  alertThresholdPercent: number;
  overCapacity: boolean;
  alert: boolean;
}
/** At least one field; capacityQuantity null removes the limit. */
export interface InventoryCapacityUpdate {
  capacityQuantity?: string | null;
  capacityAlertThreshold?: number;
}

@Injectable({ providedIn: 'root' })
export class InventoryPlanningApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/inventory';

  getForecast(query: {
    page?: number; limit?: number; search?: string; warehouseId?: string;
    periodDays?: number; leadTimeDays?: number; safetyDays?: number;
  }): Observable<InventoryPlanningPageResult<InventoryForecastRow>> {
    return this.get('/planning/forecast', query);
  }

  getReservations(query: { page?: number; limit?: number; status?: string } = {}): Observable<InventoryPlanningPageResult<InventoryReservation>> {
    return this.get('/reservations', query);
  }

  createReservation(input: {
    itemType: 'product' | 'raw-material'; itemId: string; locationId: string;
    quantity: string; reference?: string;
  }): Observable<InventoryReservation> {
    return this.post('/reservations', input);
  }

  allocateReservation(id: string): Observable<InventoryReservation> {
    return this.post(`/reservations/${id}/allocate`, {});
  }

  releaseReservation(id: string): Observable<InventoryReservation> {
    return this.post(`/reservations/${id}/release`, {});
  }

  getBins(query: { page?: number; limit?: number; warehouseId?: string } = {}): Observable<InventoryPlanningPageResult<InventoryBin>> {
    return this.get('/bins', query);
  }

  createBin(input: { warehouseId: string; code: string; name: string; parentLocationId?: string }): Observable<InventoryBin> {
    return this.post('/bins', input);
  }

  getPutawayTasks(query: { page?: number; limit?: number; status?: string } = {}): Observable<InventoryPlanningPageResult<PutawayTask>> {
    return this.get('/putaway/tasks', query);
  }

  createPutawayTask(input: {
    itemType: 'product' | 'raw-material'; itemId: string; fromLocationId: string;
    binLocationId: string; quantity: string; reference?: string;
  }): Observable<PutawayTask> {
    return this.post('/putaway/tasks', input);
  }

  completePutawayTask(id: string): Observable<PutawayTask> {
    return this.post(`/putaway/tasks/${id}/complete`, {});
  }

  getSupplierScorecards(query: { page?: number; limit?: number; days?: number; search?: string } = {}): Observable<InventoryPlanningPageResult<SupplierScorecard>> {
    return this.get('/supplier-scorecards', query);
  }

  getAuditReport(query: {
    from: string; to: string; page?: number; limit?: number; eventType?: string; search?: string;
  }): Observable<InventoryAuditReport> {
    return this.get('/reports/audit', query);
  }

  getStockAgeing(query: { search?: string; warehouseId?: string } = {}): Observable<InventoryAgeingReport> {
    return this.get('/reports/stock-ageing', query);
  }

  getCapacityReport(query: { page?: number; limit?: number; warehouseId?: string } = {}): Observable<InventoryPlanningPageResult<InventoryCapacityRow>> {
    return this.get('/planning/capacity', query);
  }

  updateCapacity(scope: InventoryCapacityRow['scope'], id: string, input: InventoryCapacityUpdate): Observable<unknown> {
    const path = scope === 'warehouse' ? `/warehouses/${encodeURIComponent(id)}/capacity` : `/bins/${encodeURIComponent(id)}/capacity`;
    return this.http.put<ApiEnvelope<unknown>>(`${this.baseUrl}${path}`, input).pipe(map(unwrap));
  }

  private get<T>(path: string, query: object): Observable<T> {
    let params = new HttpParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
    });
    return this.http.get<ApiEnvelope<T>>(`${this.baseUrl}${path}`, { params }).pipe(map(unwrap));
  }

  private post<T>(path: string, body: unknown): Observable<T> {
    return this.http.post<ApiEnvelope<T>>(`${this.baseUrl}${path}`, body).pipe(map(unwrap));
  }
}
