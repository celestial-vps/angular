import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

export interface BusinessRisk {
  id: string; branchId: string | null; branchCode?: string | null; branchName?: string | null;
  title: string; category: string; severity: number; likelihood: number; riskScore?: number;
  ownerUserId: string | null; ownerName?: string | null; mitigation: string; reviewDueAt: string | null;
  status: 'open' | 'mitigating' | 'accepted' | 'resolved'; overdue?: boolean; updatedAt: string;
}
export interface BusinessDependencyMap {
  generatedAt: string;
  branches: Array<{ id: string; code: string; name: string; warehouses: number; products: number; revenue90d: number; stockValue: number }>;
  warehouses: Array<{ id: string; code: string; name: string; branchId: string; branchName: string; products: number; stockValue: number; reservedValue: number }>;
  suppliers: Array<{ id: string; name: string; products: number; revenue90d: number; stockValue: number }>;
  channels: Array<{ channel: string; transactions: number; revenue90d: number }>;
}
export interface WarehouseClosureImpact {
  warehouse: { id: string; name: string; branchId: string };
  affectedSkuCount: number; affectedStockValue: number; potentiallyUncoveredSkuCount: number;
  items: Array<{ productId: string; sku: string; name: string; closedWarehouseStock: number; alternateWarehouseStock: number; soldAtWarehouse90d: number; potentialUncoveredUnits: number }>;
}
export interface BranchClosureImpact {
  branch: { id: string; code: string; name: string }; periodDays: number; revenue90d: number;
  projectedRevenueAtRisk90d: number; projectedRevenueRetained90d: number; costOfGoods90d: number;
  transactions90d: number; stockValue: number; reroutePct: number;
  recipientBranches: Array<{ id: string; code: string; name: string; warehouses: number; availableStockValue: number }>;
}
export interface BusinessRiskEvent { id: string; action: string; reason: string | null; snapshot: Record<string, unknown>; changedByName: string | null; createdAt: string; }
interface Envelope<T> { message: string; data: T; }
const unwrap = <T>(response: Envelope<T> | T): T =>
  typeof response === 'object' && response !== null && 'message' in response && 'data' in response
    ? (response as Envelope<T>).data : response as T;

@Injectable({ providedIn: 'root' })
export class BusinessRiskApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/business-risk';
  dependencies(): Observable<BusinessDependencyMap> { return this.http.get<Envelope<BusinessDependencyMap>>(`${this.base}/dependencies`).pipe(map(unwrap)); }
  list(): Observable<BusinessRisk[]> { return this.http.get<Envelope<BusinessRisk[]>>(`${this.base}/risks`).pipe(map(unwrap)); }
  create(input: Partial<BusinessRisk>): Observable<BusinessRisk> { return this.http.post<Envelope<BusinessRisk>>(`${this.base}/risks`, input).pipe(map(unwrap)); }
  update(id: string, input: Partial<BusinessRisk> & { reason?: string }): Observable<BusinessRisk> { return this.http.patch<Envelope<BusinessRisk>>(`${this.base}/risks/${encodeURIComponent(id)}`, input).pipe(map(unwrap)); }
  history(id: string): Observable<BusinessRiskEvent[]> { return this.http.get<Envelope<BusinessRiskEvent[]>>(`${this.base}/risks/${encodeURIComponent(id)}/history`).pipe(map(unwrap)); }
  simulateWarehouseClosure(warehouseId: string): Observable<WarehouseClosureImpact> { return this.http.post<Envelope<WarehouseClosureImpact>>(`${this.base}/simulate/warehouse-closure`, { warehouseId }).pipe(map(unwrap)); }
  simulateBranchClosure(branchId: string, reroutePct: number, recipientBranchIds: string[] = []): Observable<BranchClosureImpact> { return this.http.post<Envelope<BranchClosureImpact>>(`${this.base}/simulate/branch-closure`, { branchId, reroutePct, recipientBranchIds }).pipe(map(unwrap)); }
}
