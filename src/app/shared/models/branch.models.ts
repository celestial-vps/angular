export interface BranchWarehouse {
  id: string;
  code: string;
  name: string;
  active: boolean;
  isPosDefault: boolean;
}

export interface StoreBranch {
  id: string;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  timezone: string;
  geofenceLatitude?: number | string | null;
  geofenceLongitude?: number | string | null;
  geofenceRadiusMeters?: number | null;
  active: boolean;
  warehouses: BranchWarehouse[];
}

export interface BranchRequest {
  code: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  timezone?: string;
  geofenceLatitude?: number | null;
  geofenceLongitude?: number | null;
  geofenceRadiusMeters?: number | null;
  active?: boolean;
}

export interface BranchDashboardRow {
  id: string;
  code: string;
  name: string;
  saleCount: number;
  salesTotal: number | string;
  voidedCount: number;
  timedTransactionCount: number;
  averageTransactionMinutes: number | string | null;
  openPurchaseOrders: number;
  stockLines: number;
  availableUnits: number | string;
  inventoryValue: number | string;
  operatingExpenses: number | string;
  pendingApprovals: number;
}

export interface BranchDashboard {
  from: string;
  to: string;
  branches: BranchDashboardRow[];
  totals: Omit<BranchDashboardRow, 'id' | 'code' | 'name'>;
}

export interface BranchDailyClose {
  branch: Pick<StoreBranch, 'id' | 'code' | 'name'>;
  date: string;
  checks: {
    completedTransactions: number;
    waitingTransactions: number;
    failedTransactions: number;
    salesTotal: string;
    cashSalesTotal: string;
    nonCashSalesTotal: string;
    openShifts: number;
    closedShifts: number;
    expectedCash: string;
    countedCash: string;
    cashDifference: string;
    pendingHandoffs: number;
    pendingHandoffAmount: string;
  };
  blockers: string[];
  canClose: boolean;
  closed: null | {
    id: string;
    status: string;
    summary: BranchDailyClose['checks'];
    closingNote: string | null;
    closedBy: string;
    closedAt: string;
  };
}
