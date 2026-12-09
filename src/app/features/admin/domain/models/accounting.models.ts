export type AccountingAccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
export type AccountingReportType =
  | 'trial-balance'
  | 'income-statement'
  | 'balance-sheet'
  | 'general-ledger'
  | 'cash-flow'
  | 'inventory'
  | 'receivables'
  | 'payables'
  | 'tax'
  | 'sales'
  | 'purchases';

export interface AccountingAccount {
  id: string;
  code: string;
  name: string;
  type: AccountingAccountType;
  normalBalance: 'debit' | 'credit';
  active: boolean;
  system: boolean;
}

export interface AccountingJournalLine {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  description: string | null;
  debit: number | string;
  credit: number | string;
}

export interface AccountingJournal {
  id: string;
  entryDate: string;
  description: string;
  sourceType: string | null;
  sourceId: string | null;
  createdAt: string;
  lines: AccountingJournalLine[];
}

export interface AccountingDashboard {
  from: string;
  to: string;
  revenue: number | string;
  expenses: number | string;
  netProfit: number | string;
  cash: number | string;
  bank: number | string;
  receivables: number | string;
  payables: number | string;
}

export interface AccountingSettings {
  salesRevenue: string;
  inventory: string;
  cogs: string;
  taxPayable: string;
  receivables: string;
  payables: string;
  operatingExpense: string;
  inventoryLossExpense: string;
  fixedAssets: string;
  depreciationExpense: string;
  accumulatedDepreciation: string;
  retainedEarnings: string;
  customerStoreCreditLiability?: string;
  taxRate: string;
  paymentMethods: {
    cash: string;
    bank_transfer: string;
    card: string;
    qris: string;
    edc: string;
  };
}

export interface AccountingPeriod {
  id: string;
  startDate: string;
  endDate: string;
  status: 'closed' | 'open';
  closedAt: string;
  reopenedAt: string | null;
  reopenReason: string | null;
  events?: { id: string; eventType: 'closed' | 'reopened'; reason: string | null; actorId: string | null; occurredAt: string }[];
}

export interface AccountingCashFlowForecast {
  asOf: string;
  horizonDays: number;
  openingBalance: string;
  projectedEndingBalance: string;
  assumptions: {
    historicalWindowDays: number;
    dailySalesBaseline: string;
    dailyRefundBaseline: string;
    dailyOperatingExpenseBaseline: string;
    forecastMethod: string;
  };
  buckets: {
    from: string;
    to: string;
    receivables: string;
    payables: string;
    estimatedSalesInflow: string;
    estimatedRefundOutflow: string;
    estimatedOperatingOutflow: string;
    totalInflow: string;
    totalOutflow: string;
    openingBalance: string;
    closingBalance: string;
    itemCount: number;
  }[];
}

export interface AccountingFinancialScenario {
  asOf: string;
  horizonDays: number;
  parameters: {
    salesChangePercent: number;
    priceChangePercent: number;
    expenseChangePercent: number;
  };
  baseline: { projectedEndingCash: string; projectedProfit: string };
  scenario: { projectedEndingCash: string; projectedProfit: string };
  impact: { endingCashChange: string; profitChange: string };
  assumptions: {
    historicalWindowDays: number;
    salesChangeAffectsVolume: boolean;
    priceChangeAffectsRevenueOnly: boolean;
    expenseChangeAffectsAllHistoricalExpenses: boolean;
    forecastMethod: string;
  };
}

export interface AccountingJournalRequest {
  entryDate: string;
  description: string;
  lines: Array<{
    accountId: string;
    description?: string;
    debit: string;
    credit: string;
  }>;
}

export interface AccountingParty {
  id: string;
  name: string;
}

export type AccountingOpenItemKind = 'receivable' | 'payable';

export interface AccountingReceivableFollowUp {
  id: string;
  contactMethod: 'phone' | 'email' | 'whatsapp' | 'in_person' | 'other';
  note: string;
  contactedAt: string;
  nextFollowUpAt: string | null;
  reminderNotifiedAt: string | null;
  createdBy: string | null;
}

export interface AccountingReceivableAging {
  asOf: string;
  totalOutstanding: number | string;
  data: Array<{
    bucket: 'current' | '1-30' | '31-60' | '61-90' | '90+';
    count: number;
    outstandingAmount: number | string;
  }>;
}

export interface AccountingOpenItem {
  id: string;
  kind: AccountingOpenItemKind;
  customerId: string | null;
  customerName: string | null;
  vendorId: string | null;
  vendorName: string | null;
  reference: string;
  description: string;
  issueDate: string;
  dueDate: string | null;
  total: number | string;
  settledAmount: number | string;
  outstandingAmount: number | string;
  status: 'open' | 'partial' | 'paid';
  daysPastDue: number;
  agingBucket: 'current' | '1-30' | '31-60' | '61-90' | '90+' | 'paid';
  followUps: AccountingReceivableFollowUp[];
  payments: Array<{
    id: string;
    paidAt: string;
    amount: number | string;
    paymentMethod: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc';
  }>;
}

export interface AccountingAsset {
  id: string;
  name: string;
  assetTag: string | null;
  purchaseDate: string | null;
  purchaseCost: number | string;
  status: string;
  capitalized: boolean;
  schedule: null | {
    id: string;
    residualValue: number | string;
    usefulLifeMonths: number;
    startDate: string;
    active: boolean;
    accumulatedDepreciation: number | string;
    netBookValue: number | string;
  };
}

export type AccountingReport = Record<string, unknown>;
