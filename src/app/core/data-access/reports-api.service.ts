import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  InventoryValuationReport,
  ProfitLossReport,
  PurchasesReport,
  SalesReport,
} from '../../features/admin/domain/models/reports.models';
import { Equipment } from '../../features/admin/domain/models/equipment.models';
import { RawMaterial } from '../../features/admin/domain/models/raw-material.models';
import { ReportsRepository } from '../../features/admin/domain/reports-repository';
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

@Injectable({ providedIn: 'root' })
export class ReportsApiService implements ReportsRepository {
  private readonly http = inject(HttpClient);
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
      .get<ApiValuationReport<ApiRawMaterial>>(`${this.baseUrl}/reports/raw-materials`)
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
      .get<ApiValuationReport<ApiEquipment>>(`${this.baseUrl}/reports/equipment`)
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

  private periodParams(from: string, to: string): HttpParams {
    return new HttpParams().set('from', from).set('to', to);
  }
}
