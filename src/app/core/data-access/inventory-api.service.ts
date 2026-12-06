import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  InventoryBalance,
  InventoryHistoryReport,
  InventoryItemLine,
  InventoryLot,
  InventoryMovement,
  InventoryPage,
  InventoryReorderAlert,
  InventoryReorderSetting,
  InventoryStocktake,
  InventoryWarehouse,
  InventoryLocation,
  InventoryScanResult,
  PosInventoryReservation,
} from '../../features/admin/domain/models/inventory.models';
import {
  InventoryApproval,
  InventoryApprovalPage,
  InventoryApprovalStatus,
} from '../../features/admin/domain/models/inventory-approval.models';

type ApiEnvelope<T> = T | { message: string; data: T };
const unwrap = <T>(response: ApiEnvelope<T>): T =>
  typeof response === 'object' && response !== null && 'message' in response && 'data' in response
    ? response.data
    : response as T;

@Injectable({ providedIn: 'root' })
export class InventoryApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/inventory';

  getPosWarehouses(): Observable<InventoryWarehouse[]> {
    return this.http
      .get<ApiEnvelope<InventoryWarehouse[]>>(`${this.baseUrl}/pos/warehouses`)
      .pipe(map(unwrap));
  }

  getMyPosReservations(warehouseId?: string): Observable<PosInventoryReservation[]> {
    let params = new HttpParams();
    if (warehouseId) params = params.set('warehouseId', warehouseId);
    return this.http
      .get<ApiEnvelope<PosInventoryReservation[]>>(`${this.baseUrl}/pos/reservations`, { params })
      .pipe(map(unwrap));
  }

  createPosReservation(input: {
    productId: string;
    quantity: number;
    warehouseId: string;
    serialNumbers?: string[];
  }): Observable<PosInventoryReservation> {
    return this.http
      .post<ApiEnvelope<PosInventoryReservation>>(`${this.baseUrl}/pos/reservations`, input)
      .pipe(map(unwrap));
  }

  lookupScanCode(code: string, warehouseId?: string): Observable<InventoryScanResult> {
    let params = new HttpParams().set('code', code);
    if (warehouseId) params = params.set('warehouseId', warehouseId);
    return this.http
      .get<ApiEnvelope<InventoryScanResult>>(`${this.baseUrl}/pos/scan/lookup`, { params })
      .pipe(map(unwrap));
  }

  getWarehouses(): Observable<InventoryWarehouse[]> {
    return this.http.get<ApiEnvelope<InventoryWarehouse[]>>(`${this.baseUrl}/warehouses`).pipe(map(unwrap));
  }

  createWarehouse(input: { code: string; name: string; locationName?: string }): Observable<InventoryWarehouse> {
    return this.http.post<ApiEnvelope<InventoryWarehouse>>(`${this.baseUrl}/warehouses`, input).pipe(map(unwrap));
  }

  setDefaultWarehouse(id: string): Observable<InventoryWarehouse> {
    return this.http.put<ApiEnvelope<InventoryWarehouse>>(`${this.baseUrl}/warehouses/${id}/default`, {}).pipe(map(unwrap));
  }

  createLocation(id: string, input: { code: string; name: string }): Observable<InventoryLocation> {
    return this.http.post<ApiEnvelope<InventoryLocation>>(`${this.baseUrl}/warehouses/${id}/locations`, input).pipe(map(unwrap));
  }

  getBalances(query: { page?: number; limit?: number; search?: string; locationId?: string } = {}): Observable<InventoryPage<InventoryBalance>> {
    return this.http.get<ApiEnvelope<InventoryPage<InventoryBalance>>>(`${this.baseUrl}/balances`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  getReorderAlerts(query: {
    page?: number;
    limit?: number;
    search?: string;
    warehouseId?: string;
  } = {}): Observable<InventoryPage<InventoryReorderAlert>> {
    return this.http
      .get<ApiEnvelope<InventoryPage<InventoryReorderAlert>>>(`${this.baseUrl}/reorder-alerts`, {
        params: this.params(query),
      })
      .pipe(map(unwrap));
  }

  getHistoryReport(query: {
    from: string;
    to: string;
    page: number;
    limit: number;
    search?: string;
    warehouseId?: string;
    deadStockDays?: number;
  }): Observable<InventoryHistoryReport> {
    return this.http
      .get<ApiEnvelope<InventoryHistoryReport>>(`${this.baseUrl}/reports/history`, {
        params: this.params(query),
      })
      .pipe(map(unwrap), map((report) => ({
        ...report,
        summary: {
          ...report.summary,
          totalValue: Number(report.summary.totalValue),
          totalCostOfGoodsSold: Number(report.summary.totalCostOfGoodsSold),
          averageInventoryValue: Number(report.summary.averageInventoryValue),
          turnoverRatio: Number(report.summary.turnoverRatio),
          deadStockValue: Number(report.summary.deadStockValue),
        },
        data: report.data.map((row) => ({
          ...row,
          openingQuantity: Number(row.openingQuantity),
          openingValue: Number(row.openingValue),
          closingQuantity: Number(row.closingQuantity),
          closingValue: Number(row.closingValue),
          costOfGoodsSold: Number(row.costOfGoodsSold),
          averageInventoryValue: Number(row.averageInventoryValue),
          turnoverRatio: Number(row.turnoverRatio),
          age0To30Quantity: Number(row.age0To30Quantity),
          age31To90Quantity: Number(row.age31To90Quantity),
          ageOver90Quantity: Number(row.ageOver90Quantity),
          untrackedAgeQuantity: Number(row.untrackedAgeQuantity),
        })),
      })));
  }

  getOperationsMetrics(): Observable<{
    pendingApprovals: number;
    draftStocktakes: number;
    expiredLots: number;
    expiringLots: number;
    inventoryValue: number;
    measuredAt: string;
  }> {
    return this.http
      .get<ApiEnvelope<{
        pendingApprovals: number;
        draftStocktakes: number;
        expiredLots: number;
        expiringLots: number;
        inventoryValue: number | string;
        measuredAt: string;
      }>>(`${this.baseUrl}/operations-metrics`)
      .pipe(map((response) => {
        const metrics = unwrap(response);
        return { ...metrics, inventoryValue: Number(metrics.inventoryValue) };
      }));
  }

  getReorderSetting(query: {
    warehouseId: string;
    itemType: 'product' | 'raw-material';
    itemId: string;
  }): Observable<InventoryReorderSetting> {
    return this.http
      .get<ApiEnvelope<InventoryReorderSetting>>(`${this.baseUrl}/reorder-settings`, {
        params: this.params(query),
      })
      .pipe(map(unwrap));
  }

  saveReorderSetting(input: InventoryReorderSetting): Observable<InventoryReorderSetting> {
    return this.http
      .put<ApiEnvelope<InventoryReorderSetting>>(`${this.baseUrl}/reorder-settings`, input)
      .pipe(map(unwrap));
  }

  getApprovals(query: {
    page: number;
    limit: number;
    status?: InventoryApprovalStatus;
  }): Observable<InventoryApprovalPage> {
    return this.http
      .get<ApiEnvelope<InventoryApprovalPage>>(`${this.baseUrl}/approvals`, {
        params: this.params(query),
      })
      .pipe(map(unwrap));
  }

  approve(id: string, decisionNote?: string): Observable<InventoryApproval> {
    return this.http
      .post<ApiEnvelope<InventoryApproval>>(`${this.baseUrl}/approvals/${id}/approve`, {
        decisionNote,
      })
      .pipe(map(unwrap));
  }

  reject(id: string, decisionNote: string): Observable<InventoryApproval> {
    return this.http
      .post<ApiEnvelope<InventoryApproval>>(`${this.baseUrl}/approvals/${id}/reject`, {
        decisionNote,
      })
      .pipe(map(unwrap));
  }

  getMovements(query: { page?: number; limit?: number; itemId?: string; locationId?: string } = {}): Observable<InventoryPage<InventoryMovement>> {
    return this.http.get<ApiEnvelope<InventoryPage<InventoryMovement>>>(`${this.baseUrl}/movements`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  getExpiringLots(query: { page?: number; limit?: number; days?: number } = {}): Observable<InventoryPage<InventoryLot>> {
    return this.http.get<ApiEnvelope<InventoryPage<InventoryLot>>>(`${this.baseUrl}/expiring-lots`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  receive(input: { locationId?: string; reference?: string; notes?: string; lines: InventoryItemLine[] }): Observable<unknown> {
    return this.http.post<ApiEnvelope<unknown>>(`${this.baseUrl}/receipts`, input).pipe(map(unwrap));
  }

  adjust(input: {
    locationId: string; itemType: 'product' | 'raw-material'; itemId: string;
    direction: 'in' | 'out'; quantity: string; unitCost?: string; lotNumber?: string;
    expiryDate?: string; serialNumbers?: string[]; reason: string; reference?: string;
  }): Observable<InventoryApproval> {
    return this.http.post<ApiEnvelope<InventoryApproval>>(`${this.baseUrl}/adjustments`, input).pipe(map(unwrap));
  }

  transfer(input: {
    fromLocationId: string; toLocationId: string; reference?: string;
    lines: InventoryItemLine[];
  }): Observable<unknown> {
    return this.http.post<ApiEnvelope<unknown>>(`${this.baseUrl}/transfers`, input).pipe(map(unwrap));
  }

  updateTracking(itemType: 'product' | 'raw-material', itemId: string, trackingMode: string): Observable<unknown> {
    return this.http.patch<ApiEnvelope<unknown>>(
      `${this.baseUrl}/items/${itemType}/${itemId}/tracking`,
      { trackingMode },
    ).pipe(map(unwrap));
  }

  getSerials(itemType: 'product' | 'raw-material', itemId: string, locationId?: string): Observable<Array<{ serialNumber: string }>> {
    let params = new HttpParams().set('page', 1).set('limit', 100);
    if (locationId) params = params.set('locationId', locationId);
    return this.http.get<ApiEnvelope<Array<{ serialNumber: string }>>>(
      `${this.baseUrl}/items/${itemType}/${itemId}/serials`,
      { params },
    ).pipe(map(unwrap));
  }

  getStocktakes(query: { page?: number; limit?: number; locationId?: string } = {}): Observable<InventoryPage<InventoryStocktake>> {
    return this.http.get<ApiEnvelope<InventoryPage<InventoryStocktake>>>(`${this.baseUrl}/stocktakes`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  createStocktake(input: {
    locationId: string; cycleCountTaskId?: string; countDate: string; notes?: string;
    lines: Array<{
      itemType: 'product' | 'raw-material'; itemId: string; countedQuantity: number;
      serialNumbers?: string[]; lotNumber?: string; expiryDate?: string;
    }>;
  }): Observable<InventoryStocktake> {
    return this.http.post<ApiEnvelope<InventoryStocktake>>(`${this.baseUrl}/stocktakes`, input).pipe(map(unwrap));
  }

  postStocktake(id: string): Observable<InventoryApproval> {
    return this.http.post<ApiEnvelope<InventoryApproval>>(`${this.baseUrl}/stocktakes/${id}/post`, {}).pipe(map(unwrap));
  }

  private params(query: object): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
    }
    return params;
  }
}
