import { Observable } from 'rxjs';
import {
  InventoryValuationReport,
  ProfitLossReport,
  PurchasesReport,
  SalesReport,
} from './models/reports.models';
import { Equipment } from './models/equipment.models';
import { RawMaterial } from './models/raw-material.models';

export interface ReportsRepository {
  getSalesReport(from: string, to: string): Observable<SalesReport>;
  getPurchasesReport(from: string, to: string): Observable<PurchasesReport>;
  getRawMaterialReport(): Observable<InventoryValuationReport<RawMaterial>>;
  getEquipmentReport(): Observable<InventoryValuationReport<Equipment>>;
  getProfitLossReport(from: string, to: string): Observable<ProfitLossReport>;
}
