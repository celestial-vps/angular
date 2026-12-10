import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  CreateScheduledCustomReport,
  InventoryValuationReport,
  ProfitLossReport,
  PurchasesReport,
  ScheduledCustomReport,
  ScheduledCustomReportPage,
  SalesReport,
} from '../../features/admin/domain/models/reports.models';
import { Equipment } from '../../features/admin/domain/models/equipment.models';
import { RawMaterial } from '../../features/admin/domain/models/raw-material.models';
import { ReportsRepository } from '../../features/admin/domain/reports-repository';
import { BranchSelectionService } from '../state/branch-selection.service';
import {
  ApiEquipment,
  ApiPurchase,
  ApiRawMaterial,
  normalizeEquipment,
  normalizePurchase,
  normalizeRawMaterial,
} from './erp-api-normalizers';

type Numeric = number | string;
type ApiValuationReport<T> = { data: T[]; totalValue: Numeric };
type ApiEnvelope<T> = T | { message: string; data: T };
const unwrap = <T>(response: ApiEnvelope<T>): T =>
  typeof response === 'object' && response !== null && 'message' in response && 'data' in response
    ? response.data
    : response as T;

@Injectable({ providedIn: 'root' })
export class ReportsApiService implements ReportsRepository {
  private readonly http = inject(HttpClient);
  private readonly branchSelection = inject(BranchSelectionService);
  private readonly baseUrl = '/api/v1';

  getSalesReport(from: string, to: string): Observable<SalesReport> {
    return this.http
      .get<SalesReport>(`${this.baseUrl}/reports/sales`, { params: this.periodParams(from, to) })
      .pipe(map((report) => ({ ...report, totalRevenue: Number(report.totalRevenue) })));
  }

  getPurchasesReport(from: string, to: string): Observable<PurchasesReport> {
    return this.http
      .get<Omit<PurchasesReport, 'data'> & { data: ApiPurchase[] }>(
        `${this.baseUrl}/reports/purchases`,
        { params: this.periodParams(from, to) },
      )
      .pipe(
        map((report) => ({
          ...report,
          totalPurchases: Number(report.totalPurchases),
          data: report.data.map(normalizePurchase),
        })),
      );
  }

  getRawMaterialReport(): Observable<InventoryValuationReport<RawMaterial>> {
    return this.http
      .get<ApiValuationReport<ApiRawMaterial>>(`${this.baseUrl}/reports/raw-materials`, { params: this.branchParams() })
      .pipe(
        map((report) => ({
          ...report,
          totalValue: Number(report.totalValue),
          data: report.data.map(normalizeRawMaterial),
        })),
      );
  }

  getEquipmentReport(): Observable<InventoryValuationReport<Equipment>> {
    return this.http
      .get<ApiValuationReport<ApiEquipment>>(`${this.baseUrl}/reports/equipment`, { params: this.branchParams() })
      .pipe(
        map((report) => ({
          ...report,
          totalValue: Number(report.totalValue),
          data: report.data.map(normalizeEquipment),
        })),
      );
  }

  getProfitLossReport(from: string, to: string): Observable<ProfitLossReport> {
    return this.http
      .get<ProfitLossReport>(`${this.baseUrl}/reports/profit-loss`, {
        params: this.periodParams(from, to),
      })
      .pipe(
        map((report) => ({
          ...report,
          revenue: Number(report.revenue),
          cogs: Number(report.cogs),
          writeOffs: Number(report.writeOffs),
          grossProfit: Number(report.grossProfit),
          netProfit: Number(report.netProfit),
        })),
      );
  }

  listScheduledCustomReports(page = 1, limit = 50): Observable<ScheduledCustomReportPage> {
    let params = new HttpParams().set('page', page).set('limit', limit);
    const branchId = this.branchSelection.selectedBranchId();
    if (branchId) params = params.set('branchId', branchId);
    return this.http
      .get<ApiEnvelope<ScheduledCustomReportPage>>(`${this.baseUrl}/reports/schedules`, { params })
      .pipe(map(unwrap));
  }

  createScheduledCustomReport(input: CreateScheduledCustomReport): Observable<ScheduledCustomReport> {
    const branchId = this.branchSelection.selectedBranchId();
    return this.http
      .post<ApiEnvelope<ScheduledCustomReport>>(`${this.baseUrl}/reports/schedules`, { ...input, ...(branchId ? { branchId } : {}) })
      .pipe(map(unwrap));
  }

  deactivateScheduledCustomReport(id: string): Observable<ScheduledCustomReport> {
    return this.http
      .delete<ApiEnvelope<ScheduledCustomReport>>(
        `${this.baseUrl}/reports/schedules/${encodeURIComponent(id)}`,
      )
      .pipe(map(unwrap));
  }

  private periodParams(from: string, to: string): HttpParams {
    let params = new HttpParams().set('from', from).set('to', to);
    const branchId = this.branchSelection.selectedBranchId();
    if (branchId) params = params.set('branchId', branchId);
    return params;
  }

  private branchParams(): HttpParams {
    const branchId = this.branchSelection.selectedBranchId();
    return branchId ? new HttpParams().set('branchId', branchId) : new HttpParams();
  }
}
