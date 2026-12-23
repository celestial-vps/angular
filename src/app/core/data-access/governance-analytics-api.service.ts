import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export type AccessReviewDecision = 'retain' | 'revoke' | 'change';
export type SensitiveExportDecision = 'approved' | 'rejected';
export type KpiMetric = 'sales_net' | 'sales_count' | 'average_order_value' | 'units_sold' | 'gross_margin' | 'return_rate';

export interface AccessReviewCampaign {
  id: string; name: string; status: 'open' | 'completed'; dueAt: string | null; createdAt: string;
  itemCount: number; reviewedCount: number;
}
export interface AccessReviewItem {
  id: string; userId: string; name: string; email: string; roleCode: string; branchIds: string[];
  decision: AccessReviewDecision | null; decisionNote: string | null; reviewedAt: string | null;
}
export interface SensitiveExportRequest {
  id: string; requesterId: string; exportType: string; filters: Record<string, unknown>; reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'completed'; approverId: string | null; decisionNote: string | null;
  approvedAt: string | null; expiresAt: string | null; createdAt: string;
}
export interface SensitiveExportConsumed { exportType: string; filters: Record<string, unknown>; requesterId: string; }
export interface KpiDefinition { id: string; code: string; label: string; metric: KpiMetric; active: boolean; displayOrder: number; }
export interface KpiValue { code: string; label: string; metric: KpiMetric; value: number | string; }
export interface SalesAnomaly { day: string; sales: number | string; count: number; baselineMean: number | string; zScore: number | string; }
export interface ProductAffinity { productA: string; productB: string; productAName: string | null; productBName: string | null; sharedOrders: number; }
export interface VendorPriceRow {
  itemId: string; itemName: string | null; vendorId: string; vendorName: string; unitCost: number | string;
  startDate: string; endDate: string; paymentTermDays: number | null;
}
export type VendorPriceItemType = 'product' | 'raw-material';

@Injectable({ providedIn: 'root' })
export class GovernanceAnalyticsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/governance';

  listAccessReviews(): Observable<AccessReviewCampaign[]> { return this.get<AccessReviewCampaign[]>('/access-reviews'); }
  createAccessReview(input: { name: string; dueAt: string | null }): Observable<{ id: string }> { return this.post('/access-reviews', input); }
  listAccessReviewItems(campaignId: string): Observable<AccessReviewItem[]> {
    return this.get<AccessReviewItem[]>(`/access-reviews/${encodeURIComponent(campaignId)}/items`);
  }
  decideAccessReviewItem(itemId: string, input: { decision: AccessReviewDecision; note: string }): Observable<{ id: string }> {
    return this.post(`/access-reviews/items/${encodeURIComponent(itemId)}/decision`, input);
  }
  completeAccessReview(campaignId: string): Observable<{ id: string }> {
    return this.post(`/access-reviews/${encodeURIComponent(campaignId)}/complete`, {});
  }

  listSensitiveExports(): Observable<SensitiveExportRequest[]> { return this.get<SensitiveExportRequest[]>('/sensitive-exports'); }
  requestSensitiveExport(input: { exportType: string; reason: string; filters?: Record<string, unknown> }): Observable<{ id: string; status: string }> {
    return this.post('/sensitive-exports', input);
  }
  decideSensitiveExport(id: string, input: { decision: SensitiveExportDecision; note: string }): Observable<{ id: string; status: string }> {
    return this.post(`/sensitive-exports/${encodeURIComponent(id)}/decision`, input);
  }
  consumeSensitiveExport(id: string): Observable<SensitiveExportConsumed> {
    return this.post(`/sensitive-exports/${encodeURIComponent(id)}/consume`, {});
  }

  listKpis(): Observable<KpiDefinition[]> { return this.get<KpiDefinition[]>('/kpis'); }
  createKpi(input: { code: string; label: string; metric: KpiMetric; displayOrder: number }): Observable<KpiDefinition> { return this.post('/kpis', input); }
  kpiSummary(from: string, to: string): Observable<KpiValue[]> {
    return this.get<KpiValue[]>('/kpis/summary', new HttpParams().set('from', from).set('to', to));
  }

  listSalesAnomalies(): Observable<SalesAnomaly[]> { return this.get<SalesAnomaly[]>('/sales-anomalies'); }
  listProductAffinity(): Observable<ProductAffinity[]> { return this.get<ProductAffinity[]>('/storefront/affinity'); }
  vendorPriceComparison(itemType: VendorPriceItemType): Observable<VendorPriceRow[]> {
    return this.get<VendorPriceRow[]>('/vendors/price-comparison', new HttpParams().set('itemType', itemType));
  }

  private get<T>(path: string, params?: HttpParams): Observable<T> {
    return this.http.get<T>(`${this.baseUrl}${path}`, { params });
  }
  private post<T>(path: string, body: unknown): Observable<T> {
    return this.http.post<T>(`${this.baseUrl}${path}`, body);
  }
}
