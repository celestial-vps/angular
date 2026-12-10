import { InventoryWarehouse } from '../../features/admin/domain/models/inventory.models';

export type StoreOperationsPeriodType = 'day' | 'month';
export type StoreOperationsChecklistChecks = {
  cashReviewed: boolean;
  stockReviewed: boolean;
  purchasesReviewed: boolean;
  journalsReviewed: boolean;
};

export interface StoreOperationsChecklist {
  id: string;
  warehouseId: string;
  periodType: StoreOperationsPeriodType;
  periodStart: string;
  periodEnd: string;
  checks: StoreOperationsChecklistChecks;
  status: 'draft' | 'completed';
  notes: string | null;
  completedAt: string | null;
}

export interface StoreOperationsChecklistMetrics {
  openShifts: number;
  unreconciledShifts: number;
  pendingApprovals: number;
  openPurchaseOrders: number;
  unbalancedJournals: number;
}

export interface StoreOperationsTask {
  id: string;
  warehouseId: string;
  title: string;
  description: string | null;
  assignedTo: string | null;
  dueAt: string | null;
  status: 'open' | 'in_progress' | 'completed';
  completionNote: string | null;
  evidenceUrl: string | null;
  completedAt: string | null;
  assignee?: { id: string; name: string } | null;
}

export interface StoreOperationsIncident {
  id: string;
  warehouseId: string;
  category: 'loss' | 'damage' | 'customer' | 'safety' | 'equipment' | 'security' | 'other';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  occurredAt: string;
  status: 'open' | 'resolved';
  assignedTo: string | null;
  resolutionNote: string | null;
  evidenceUrl: string | null;
  resolvedAt: string | null;
  assignee?: { id: string; name: string } | null;
}

export interface EquipmentMaintenanceRecord {
  id: string;
  equipmentId: string;
  warehouseId: string;
  serviceDate: string;
  nextServiceDate: string | null;
  maintenanceType: 'scheduled' | 'repair' | 'inspection';
  serviceProvider: string | null;
  cost: number | string;
  notes: string | null;
  equipment?: { id: string; name: string; assetTag: string | null } | null;
}

export interface StoreWasteEntry {
  id: string;
  warehouseId: string;
  category: 'damaged' | 'expired' | 'packaging' | 'other';
  itemName: string;
  quantity: number | string;
  unit: string;
  estimatedCost: number | string;
  occurredAt: string;
  notes: string | null;
}

export interface StoreTemperatureLog {
  id: string;
  warehouseId: string;
  area: string;
  temperatureCelsius: number | string;
  minimumCelsius: number | string;
  maximumCelsius: number | string;
  withinRange: boolean;
  notes: string | null;
  checkedBy: string | null;
  createdAt: string;
}

export interface StoreCleanlinessLog {
  id: string;
  warehouseId: string;
  area: string;
  condition: 'clean' | 'needs_attention';
  notes: string | null;
  checkedBy: string | null;
  createdAt: string;
}

export interface StoreAssetHandover {
  id: string;
  warehouseId: string;
  assetType: 'key' | 'access_card' | 'device' | 'other';
  assetLabel: string;
  handedTo: string;
  handedBy: string;
  handoverNote: string | null;
  status: 'out' | 'returned';
  receivedAt: string;
  returnedBy: string | null;
  returnedAt: string | null;
  returnNote: string | null;
}

export type BranchOperatingCostCategory =
  | 'rent'
  | 'utilities'
  | 'maintenance'
  | 'supplies'
  | 'logistics'
  | 'marketing'
  | 'other';

export interface BranchOperatingCost {
  id: string;
  branchId: string;
  category: BranchOperatingCostCategory;
  description: string;
  amount: string | number;
  expenseDate: string;
  reference: string | null;
  notes: string | null;
  branch?: { id: string; code: string; name: string };
}

export interface BranchOperatingCostTrend {
  branchId: string;
  branchCode: string;
  branchName: string;
  category: BranchOperatingCostCategory;
  month: string;
  entryCount: number;
  total: number;
}

export interface BranchBudgetReportRow {
  branchId: string;
  branchCode: string;
  branchName: string;
  month: string;
  category: BranchOperatingCostCategory;
  budgetAmount: number;
  actualAmount: number;
  varianceAmount: number;
  utilizationPercent: number | null;
  notes: string | null;
}

export interface StoreOperationsPage<T> {
  data: T[];
  pagination: { page: number; limit: number; total: number };
}

export type { InventoryWarehouse };
