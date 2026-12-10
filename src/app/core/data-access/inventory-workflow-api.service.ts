import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  CycleCountSchedule,
  CycleCountTask,
  FulfillmentOrder,
  InventoryTransferOrder,
  PurchaseOrder,
  PurchasePriceVarianceReport,
  QualityInspection,
  RecallTarget,
  SupplierReturn,
  WorkflowPage,
} from '../../features/admin/domain/models/inventory-workflow.models';

type ApiEnvelope<T> = T | { message: string; data: T };
const unwrap = <T>(response: ApiEnvelope<T>): T =>
  typeof response === 'object' && response !== null && 'message' in response && 'data' in response
    ? response.data
    : response as T;

@Injectable({ providedIn: 'root' })
export class InventoryWorkflowApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/inventory';

  getPurchaseOrders(query: { page?: number; limit?: number; status?: string } = {}): Observable<WorkflowPage<PurchaseOrder>> {
    return this.getPage('/purchase-orders', query);
  }

  getPurchasePriceVariance(query: {
    from: string;
    to: string;
    page?: number;
    limit?: number;
    vendorId?: string;
  }): Observable<PurchasePriceVarianceReport> {
    return this.http
      .get<ApiEnvelope<PurchasePriceVarianceReport>>(`${this.baseUrl}/purchase-orders/price-variance`, {
        params: this.params(query),
      })
      .pipe(map(unwrap));
  }

  createPurchaseOrder(input: {
    vendorId: string;
    warehouseId: string;
    orderDate?: string;
    expectedDate?: string;
    items: Array<{
      itemType: 'product' | 'raw-material';
      itemId: string;
      orderedQuantity: string;
      unitCost: string;
    }>;
  }): Observable<PurchaseOrder> {
    return this.post('/purchase-orders', input);
  }

  orderPurchaseOrder(id: string): Observable<PurchaseOrder> {
    return this.post(`/purchase-orders/${id}/order`, {});
  }

  cancelPurchaseOrder(id: string): Observable<PurchaseOrder> {
    return this.post(`/purchase-orders/${id}/cancel`, {});
  }

  receivePurchaseOrder(id: string, input: {
    idempotencyKey?: string;
    landedCostAmount?: string;
    dueDate?: string;
    evidenceUrls?: string[];
    lines: Array<{
      purchaseOrderLineId: string;
      quantity: string;
      lotNumber?: string;
      expiryDate?: string;
      serialNumbers?: string[];
    }>;
  }): Observable<unknown> {
    return this.post(`/purchase-orders/${id}/receive`, input);
  }

  getQualityInspections(query: { page?: number; limit?: number; status?: string } = {}): Observable<WorkflowPage<QualityInspection>> {
    return this.getPage('/quality/inspections', query);
  }

  decideQualityLine(id: string, status: 'accepted' | 'rejected', decisionNote?: string): Observable<QualityInspection> {
    return this.post(`/quality/inspection-lines/${id}/decision`, { status, decisionNote });
  }

  getTransferOrders(query: { page?: number; limit?: number; status?: string } = {}): Observable<WorkflowPage<InventoryTransferOrder>> {
    return this.getPage('/transfer-orders', query);
  }

  createTransferOrder(input: {
    sourceLocationId: string;
    destinationLocationId: string;
    notes?: string;
    scheduledDispatchAt?: string;
    items: Array<{
      itemType: 'product' | 'raw-material';
      itemId: string;
      quantity: string;
      serialNumbers?: string[];
    }>;
  }): Observable<InventoryTransferOrder> {
    return this.post('/transfer-orders', input);
  }

  approveTransferOrder(id: string, decisionNote?: string): Observable<InventoryTransferOrder> {
    return this.post(`/transfer-orders/${id}/approve`, { decisionNote });
  }

  rejectTransferOrder(id: string, decisionNote: string): Observable<InventoryTransferOrder> {
    return this.post(`/transfer-orders/${id}/reject`, { decisionNote });
  }

  dispatchTransferOrder(id: string): Observable<InventoryTransferOrder> {
    return this.post(`/transfer-orders/${id}/dispatch`, {});
  }

  receiveTransferOrder(id: string): Observable<InventoryTransferOrder> {
    return this.post(`/transfer-orders/${id}/receive`, {});
  }

  getSupplierReturns(query: { page?: number; limit?: number; status?: string } = {}): Observable<WorkflowPage<SupplierReturn>> {
    return this.getPage('/supplier-returns', query);
  }

  createSupplierReturn(input: {
    vendorId: string;
    reason: string;
    items: Array<{ itemType: 'product' | 'raw-material'; itemId: string; quantity: string }>;
  }): Observable<SupplierReturn> {
    return this.post('/supplier-returns', input);
  }

  updateSupplierReturnStatus(id: string, status: string, resolutionNote?: string): Observable<SupplierReturn> {
    return this.patch(`/supplier-returns/${id}/status`, { status, resolutionNote });
  }

  getCycleCountSchedules(query: { page?: number; limit?: number } = {}): Observable<WorkflowPage<CycleCountSchedule>> {
    return this.getPage('/cycle-count/schedules', query);
  }

  createCycleCountSchedule(input: {
    locationId: string;
    name: string;
    frequencyDays: number;
    nextDueDate?: string;
  }): Observable<CycleCountSchedule> {
    return this.post('/cycle-count/schedules', input);
  }

  setCycleCountScheduleActive(id: string, active: boolean): Observable<CycleCountSchedule> {
    return this.patch(`/cycle-count/schedules/${id}`, { active });
  }

  generateCycleCountTask(scheduleId: string): Observable<CycleCountTask> {
    return this.post(`/cycle-count/schedules/${scheduleId}/generate`, {});
  }

  getCycleCountTasks(query: { page?: number; limit?: number; status?: string } = {}): Observable<WorkflowPage<CycleCountTask>> {
    return this.getPage('/cycle-count/tasks', query);
  }

  startCycleCountTask(id: string): Observable<CycleCountTask> {
    return this.post(`/cycle-count/tasks/${id}/start`, {});
  }

  getRecallTargets(query: {
    page?: number;
    limit?: number;
    search?: string;
    type?: 'all' | 'lot' | 'serial';
  } = {}): Observable<WorkflowPage<RecallTarget>> {
    return this.getPage('/recall/targets', query);
  }

  setRecallHold(target: RecallTarget, action: 'hold' | 'release', reason: string): Observable<unknown> {
    return this.post(`/recall/${target.targetType}/${target.targetId}/${action}`, { reason });
  }

  traceRecallTarget(target: RecallTarget): Observable<unknown> {
    const type = target.targetType === 'lot' ? 'lots' : 'serials';
    return this.http
      .get<ApiEnvelope<unknown>>(`${this.baseUrl}/recall/${type}/${target.targetId}/trace`)
      .pipe(map(unwrap));
  }

  getEligibleFulfillmentSales(query: { page?: number; limit?: number } = {}): Observable<WorkflowPage<{
    id: string;
    warehouseId?: string;
    total: number | string;
    createdAt: string;
    items: Array<{ productName: string; quantity: number }>;
  }>> {
    return this.getPage('/fulfillment/eligible-sales', query);
  }

  getFulfillmentOrders(query: { page?: number; limit?: number; status?: string } = {}): Observable<WorkflowPage<FulfillmentOrder>> {
    return this.getPage('/fulfillment/orders', query);
  }

  createFulfillmentOrder(input: {
    saleId: string;
    fulfillmentType?: 'pickup' | 'delivery';
    pickupSlotId?: string;
    recipientName?: string;
    deliveryAddress?: string;
    pickupLocation?: string;
    pickupWindowStart?: string;
    pickupWindowEnd?: string;
    notes?: string;
  }): Observable<FulfillmentOrder> {
    return this.post('/fulfillment/orders', input);
  }

  updateFulfillmentStatus(id: string, input: {
    status: string;
    carrier?: string;
    trackingNumber?: string;
  }): Observable<FulfillmentOrder> {
    return this.patch(`/fulfillment/orders/${id}/status`, input);
  }

  createFulfillmentShipment(id: string, input: {
    carrier: string;
    trackingNumber: string;
    items: Array<{ saleItemId: string; quantity: string }>;
  }): Observable<FulfillmentOrder> {
    return this.post(`/fulfillment/orders/${id}/shipments`, input);
  }

  deliverFulfillmentShipment(id: string): Observable<unknown> {
    return this.post(`/fulfillment/shipments/${id}/deliver`, {});
  }

  cancelFulfillmentOrder(id: string): Observable<FulfillmentOrder> {
    return this.updateFulfillmentStatus(id, { status: 'cancelled' });
  }

  private getPage<T>(path: string, query: object): Observable<WorkflowPage<T>> {
    return this.http.get<ApiEnvelope<WorkflowPage<T>>>(`${this.baseUrl}${path}`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  private post<T>(path: string, input: unknown): Observable<T> {
    return this.http.post<ApiEnvelope<T>>(`${this.baseUrl}${path}`, input).pipe(map(unwrap));
  }

  private patch<T>(path: string, input: unknown): Observable<T> {
    return this.http.patch<ApiEnvelope<T>>(`${this.baseUrl}${path}`, input).pipe(map(unwrap));
  }

  private params(query: object): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
    }
    return params;
  }
}
