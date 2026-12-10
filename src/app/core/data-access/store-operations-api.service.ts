import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  EquipmentMaintenanceRecord,
  BranchOperatingCost,
  BranchOperatingCostCategory,
  BranchOperatingCostTrend,
  BranchBudgetReportRow,
  StoreOperationsChecklist,
  StoreOperationsChecklistChecks,
  StoreOperationsChecklistMetrics,
  StoreOperationsIncident,
  StoreOperationsPage,
  StoreOperationsPeriodType,
  StoreOperationsTask,
  StoreWasteEntry,
  StoreTemperatureLog,
  StoreCleanlinessLog,
  StoreAssetHandover,
} from '../../shared/models/store-operations.models';
import { InventoryWarehouse } from '../../features/admin/domain/models/inventory.models';

type ApiEnvelope<T> = T | { message: string; data: T };
const unwrap = <T>(response: ApiEnvelope<T>): T =>
  typeof response === 'object' && response !== null && 'message' in response && 'data' in response
    ? response.data
    : response as T;

@Injectable({ providedIn: 'root' })
export class StoreOperationsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/store-operations';

  getWarehouses(): Observable<InventoryWarehouse[]> {
    return this.http
      .get<ApiEnvelope<InventoryWarehouse[]>>(`${this.baseUrl}/warehouses`)
      .pipe(map(unwrap));
  }

  getTasks(warehouseId: string): Observable<StoreOperationsPage<StoreOperationsTask>> {
    return this.getPage('tasks', warehouseId);
  }

  createTask(input: {
    warehouseId: string;
    title: string;
    description: string | null;
    assignedTo: string | null;
    dueAt: string | null;
  }): Observable<StoreOperationsTask> {
    return this.post('tasks', input);
  }

  updateTask(id: string, input: {
    status: StoreOperationsTask['status'];
    completionNote?: string | null;
    evidenceUrl?: string | null;
  }): Observable<StoreOperationsTask> {
    return this.http
      .patch<ApiEnvelope<StoreOperationsTask>>(`${this.baseUrl}/tasks/${id}`, input)
      .pipe(map(unwrap));
  }

  getIncidents(warehouseId: string): Observable<StoreOperationsPage<StoreOperationsIncident>> {
    return this.getPage('incidents', warehouseId);
  }

  createIncident(input: {
    warehouseId: string;
    category: StoreOperationsIncident['category'];
    severity: StoreOperationsIncident['severity'];
    title: string;
    description: string;
    occurredAt: string;
    assignedTo: string | null;
    evidenceUrl: string | null;
  }): Observable<StoreOperationsIncident> {
    return this.post('incidents', input);
  }

  resolveIncident(id: string, resolutionNote: string): Observable<StoreOperationsIncident> {
    return this.post(`incidents/${id}/resolve`, { resolutionNote });
  }

  getMaintenance(warehouseId: string): Observable<StoreOperationsPage<EquipmentMaintenanceRecord>> {
    return this.getPage('maintenance', warehouseId);
  }

  createMaintenance(input: {
    equipmentId: string;
    warehouseId: string;
    serviceDate: string;
    nextServiceDate: string | null;
    maintenanceType: EquipmentMaintenanceRecord['maintenanceType'];
    serviceProvider: string | null;
    cost: string;
    notes: string | null;
  }): Observable<EquipmentMaintenanceRecord> {
    return this.post('maintenance', input);
  }

  getWaste(warehouseId: string): Observable<StoreOperationsPage<StoreWasteEntry>> {
    return this.getPage('waste', warehouseId);
  }

  getTemperatureLogs(warehouseId: string): Observable<StoreOperationsPage<StoreTemperatureLog>> {
    return this.getPage('temperatures', warehouseId);
  }

  createTemperatureLog(input: {
    warehouseId: string;
    area: string;
    temperatureCelsius: number;
    minimumCelsius: number;
    maximumCelsius: number;
    notes: string | null;
  }): Observable<StoreTemperatureLog> {
    return this.post('temperatures', input);
  }

  getCleanlinessLogs(warehouseId: string): Observable<StoreOperationsPage<StoreCleanlinessLog>> {
    return this.getPage('cleanliness', warehouseId);
  }

  createCleanlinessLog(input: {
    warehouseId: string;
    area: string;
    condition: StoreCleanlinessLog['condition'];
    notes: string | null;
  }): Observable<StoreCleanlinessLog> {
    return this.post('cleanliness', input);
  }

  getAssetHandovers(warehouseId: string): Observable<StoreOperationsPage<StoreAssetHandover>> {
    return this.getPage('asset-handovers', warehouseId);
  }

  createAssetHandover(input: {
    warehouseId: string;
    assetType: StoreAssetHandover['assetType'];
    assetLabel: string;
    handedTo: string;
    handoverNote: string | null;
  }): Observable<StoreAssetHandover> {
    return this.post('asset-handovers', input);
  }

  returnAssetHandover(id: string, returnNote: string | null): Observable<StoreAssetHandover> {
    return this.post(`asset-handovers/${id}/return`, { returnNote });
  }

  getBranchOperatingCosts(input: {
    branchId?: string;
    category?: BranchOperatingCostCategory | 'all';
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  } = {}): Observable<StoreOperationsPage<BranchOperatingCost>> {
    let params = new HttpParams()
      .set('page', input.page ?? 1)
      .set('limit', input.limit ?? 100)
      .set('category', input.category ?? 'all');
    if (input.branchId) params = params.set('branchId', input.branchId);
    if (input.from) params = params.set('from', input.from);
    if (input.to) params = params.set('to', input.to);
    return this.http
      .get<ApiEnvelope<StoreOperationsPage<BranchOperatingCost>>>(`${this.baseUrl}/expenses`, { params })
      .pipe(map(unwrap));
  }

  createBranchOperatingCost(input: {
    branchId: string;
    category: BranchOperatingCostCategory;
    description: string;
    amount: string;
    expenseDate: string;
    reference: string | null;
    notes: string | null;
  }): Observable<BranchOperatingCost> {
    return this.post('expenses', input);
  }

  getBranchOperatingCostTrends(input: {
    branchId?: string;
    from: string;
    to: string;
  }): Observable<BranchOperatingCostTrend[]> {
    let params = new HttpParams().set('from', input.from).set('to', input.to);
    if (input.branchId) params = params.set('branchId', input.branchId);
    return this.http
      .get<ApiEnvelope<BranchOperatingCostTrend[]>>(`${this.baseUrl}/expenses/trends`, { params })
      .pipe(map(unwrap));
  }

  getBranchBudgetReport(input: { month: string; branchId?: string }): Observable<BranchBudgetReportRow[]> {
    let params = new HttpParams().set('month', input.month);
    if (input.branchId) params = params.set('branchId', input.branchId);
    return this.http
      .get<ApiEnvelope<BranchBudgetReportRow[]>>(`${this.baseUrl}/budgets/report`, { params })
      .pipe(map(unwrap));
  }

  saveBranchBudget(input: {
    branchId: string;
    month: string;
    category: BranchOperatingCostCategory;
    budgetAmount: string;
    notes: string | null;
  }): Observable<unknown> {
    return this.http
      .put<ApiEnvelope<unknown>>(`${this.baseUrl}/budgets`, input)
      .pipe(map(unwrap));
  }

  createWaste(input: {
    warehouseId: string;
    category: StoreWasteEntry['category'];
    itemName: string;
    quantity: string;
    unit: string;
    estimatedCost: string;
    occurredAt: string;
    notes: string | null;
  }): Observable<StoreWasteEntry> {
    return this.post('waste', input);
  }

  getChecklist(input: {
    warehouseId: string;
    periodType: StoreOperationsPeriodType;
    periodStart: string;
  }): Observable<{ checklist: StoreOperationsChecklist | null; metrics: StoreOperationsChecklistMetrics }> {
    let params = new HttpParams()
      .set('warehouseId', input.warehouseId)
      .set('periodType', input.periodType)
      .set('periodStart', input.periodStart);
    return this.http
      .get<ApiEnvelope<{ checklist: StoreOperationsChecklist | null; metrics: StoreOperationsChecklistMetrics }>>(
        `${this.baseUrl}/checklists`,
        { params },
      )
      .pipe(map(unwrap));
  }

  saveChecklist(input: {
    warehouseId: string;
    periodType: StoreOperationsPeriodType;
    periodStart: string;
    periodEnd: string;
    checks: StoreOperationsChecklistChecks;
    notes: string | null;
  }): Observable<StoreOperationsChecklist> {
    return this.post('checklists', input);
  }

  completeChecklist(id: string): Observable<StoreOperationsChecklist> {
    return this.post(`checklists/${id}/complete`, {});
  }

  private getPage<T>(path: string, warehouseId: string): Observable<StoreOperationsPage<T>> {
    const params = new HttpParams().set('warehouseId', warehouseId).set('page', 1).set('limit', 100);
    return this.http
      .get<ApiEnvelope<StoreOperationsPage<T>>>(`${this.baseUrl}/${path}`, { params })
      .pipe(map(unwrap));
  }

  private post<T>(path: string, input: object): Observable<T> {
    return this.http
      .post<ApiEnvelope<T>>(`${this.baseUrl}/${path}`, input)
      .pipe(map(unwrap));
  }
}
