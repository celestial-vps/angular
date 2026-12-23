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
  currencyCode?: string;
  exchangeRate?: string | number;
  createdAt: string;
  lines: AccountingJournalLine[];
  /** Set by GET /accounting/journals: manual journals that have not been reversed can be reversed. */
  reversible?: boolean;
  reversedByJournalId?: string | null;
  reversedOn?: string | null;
}

export interface AccountingJournalDraft {
  id: string;
  branchId: string | null;
  entryDate: string;
  description: string;
  currencyCode: string;
  exchangeRate: string | number | null;
  status: 'draft';
  createdAt?: string;
  lines: Array<Partial<AccountingJournalLine> & Pick<AccountingJournalLine, 'accountId' | 'debit' | 'credit'>>;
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
  functionalCurrency: string;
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
  pph23Payable?: string;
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

export interface AccountingCloseChecklist {
  id: string;
  startDate: string;
  endDate: string;
  status: 'open' | 'ready';
  createdBy: string | null;
  createdAt: string;
  tasks: AccountingCloseChecklistTask[];
}

export interface AccountingCloseChecklistTask {
  id: string;
  taskCode: string;
  title: string;
  position: number;
  status: 'pending' | 'completed' | 'approved' | 'rejected';
  ownerId: string | null;
  ownerName: string | null;
  completedBy: string | null;
  completedByName: string | null;
  completedAt: string | null;
  completionNote: string | null;
  reviewedBy: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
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
  currencyCode?: string;
  exchangeRate?: number;
  lines: Array<{
    accountId: string;
    description?: string;
    debit: string;
    credit: string;
  }>;
}

export interface AccountingFxRate {
  id: string;
  currencyCode: string;
  effectiveDate: string;
  functionalUnitsPerUnit: string | number;
  source: string;
  recordedBy: string | null;
  createdAt: string;
}

export interface AccountingFxRatesResponse {
  functionalCurrency: string;
  data: AccountingFxRate[];
}

export interface AccountingFxRevaluationResult {
  id: string;
  asOf: string;
  journalId: string;
  functionalCurrency: string;
  exchangeRates: Record<string, number>;
  adjustedAccounts: number;
  status?: 'posted' | 'already_revalued';
}

export interface AccountingRecurringJournal {
  id: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string | null;
  dayOfMonth: number;
  lines: AccountingJournalRequest['lines'];
  active: boolean;
  createdBy: string | null;
  recentRuns?: Array<{
    id: string;
    periodDate: string;
    status: 'pending' | 'succeeded' | 'failed';
    journalId: string | null;
    errorMessage: string | null;
  }>;
}

export interface AccountingBankStatementLine {
  transactionDate: string;
  description: string;
  reference?: string;
  direction: 'in' | 'out';
  amount: string;
}

export interface AccountingBankReconciliationLine extends AccountingBankStatementLine {
  journalLineId: string | null;
  journalDate: string | null;
  journalDescription: string | null;
  matchStatus: 'matched' | 'ambiguous' | 'unmatched';
}

export interface AccountingBankJournalCandidate {
  journalLineId: string;
  entryDate: string;
  description: string;
}

export interface AccountingBankReconciliationReviewLine extends AccountingBankReconciliationLine {
  id: string;
  matchedBy: string | null;
  matchedAt: string | null;
  candidates: AccountingBankJournalCandidate[];
}

export interface AccountingBankReconciliationPreview {
  accountId: string;
  statementReference: string;
  statementDate: string;
  lines: AccountingBankReconciliationLine[];
  matchedCount: number;
  reviewCount: number;
}

export interface AccountingBankReconciliation {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  statementReference: string;
  statementDate: string;
  lineCount: number;
  matchedCount: number;
  reviewCount: number;
  createdAt: string;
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

export type AccountingAgingBucket = 'current' | '1-30' | '31-60' | '61-90' | '90+';

/** Supplier invoices owed on a date, grouped by days past due (GET /accounting/payables/aging). */
export interface AccountingPayablesAging {
  asOf: string;
  totalOutstanding: string;
  buckets: Array<{ bucket: AccountingAgingBucket; count: number; outstandingAmount: string }>;
  dueSoon: { days: number; count: number; outstandingAmount: string };
  vendors: Array<{
    vendorId: string;
    vendorName: string | null;
    count: number;
    totalOutstanding: string;
    buckets: Record<AccountingAgingBucket, string>;
    oldestDaysPastDue: number;
  }>;
  items: Array<{
    id: string;
    vendorId: string;
    vendorName: string | null;
    reference: string;
    description: string;
    issueDate: string;
    dueDate: string | null;
    total: string;
    paidAmount: string;
    outstandingAmount: string;
    daysPastDue: number;
    daysUntilDue: number | null;
    bucket: AccountingAgingBucket;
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

/** PPh 23 withheld from a supplier payment. */
export interface AccountingWithholdingRequest {
  category: 'services' | 'rent' | 'dividend' | 'interest' | 'royalty' | 'prize';
  baseAmount?: string;
  objectCode?: string | null;
}
export interface AccountingSettlementResult {
  id: string;
  settledAmount: string;
  outstandingAmount: string;
  status: 'open' | 'partial' | 'paid';
  withholding?: {
    id: string; category: string; objectCode: string | null; baseAmount: string; rate: number;
    amount: string; netPaid: string; withoutTaxId: boolean; taxPeriod: string;
  };
}
export interface AccountingWithholding {
  id: string; taxType: 'pph23'; category: string; objectCode: string | null;
  baseAmount: string; rate: string; amount: string;
  vendorId: string; vendorName: string; vendorNpwp: string | null; vendorNitku: string | null; vendorTaxName: string;
  withoutTaxId: boolean; taxPeriod: string; withheldAt: string; certificateNumber: string | null;
  journalId: string; invoiceReference: string;
}
export interface AccountingWithholdingRegister {
  period: string;
  summary: { count: number; baseAmount: string; amount: string; withoutCertificate: number };
  data: AccountingWithholding[];
}

/** Monthly VAT return (SPT Masa PPN) preparation. */
export interface VatAmounts { count: number; dpp: string; vat: string; }
export interface VatReturnSummary {
  period: string;
  output: { posSales: VatAmounts; receivableInvoices: VatAmounts; salesReturns: VatAmounts; totalDpp: string; totalVat: string };
  input: VatAmounts & { maxCreditDelayPeriods: number };
  netVat: string;
  result: 'underpaid' | 'overpaid' | 'nil';
}
export interface VatInputInvoice {
  id: string; vendorId: string; vendorName: string; vendorNpwp: string;
  taxInvoiceNumber: string; taxInvoiceDate: string; dpp: string; vatAmount: string; creditPeriod: string;
  reference: string | null; status: 'active' | 'void'; voidReason: string | null;
}
export interface VatInputInvoiceRequest {
  vendorId: string; taxInvoiceNumber: string; taxInvoiceDate: string; dpp: string; vatAmount: string;
  creditPeriod?: string | null; reference?: string | null;
}
