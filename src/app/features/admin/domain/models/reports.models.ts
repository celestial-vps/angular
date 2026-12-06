import type { Sale } from '../../../../shared/models/sales.models';
import type { Purchase } from './purchase.models';
import type { RawMaterial } from './raw-material.models';
import type { Equipment } from './equipment.models';

export interface SalesReport {
  from: string;
  to: string;
  totalRevenue: number;
  transactionCount: number;
  data: SalesReportRow[];
}

export interface SalesReportRow {
  id: string;
  date: string;
  customerId: string | null;
  customerName: string | null;
  total: number | string;
  status: Sale['status'];
}

export interface PurchasesReport {
  from: string;
  to: string;
  totalPurchases: number;
  purchaseCount: number;
  data: Purchase[];
}

export interface InventoryValuationReport<T> {
  data: T[];
  totalValue: number;
}

export type RawMaterialValuationReport = InventoryValuationReport<RawMaterial>;
export type EquipmentValuationReport = InventoryValuationReport<Equipment>;

export interface ProfitLossReport {
  from: string;
  to: string;
  revenue: number;
  cogs: number;
  writeOffs: number;
  grossProfit: number;
  netProfit: number;
}
