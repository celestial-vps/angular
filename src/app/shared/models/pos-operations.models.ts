import { PageResponse } from './pagination.models';
import { Sale, CheckoutRequest } from './sales.models';

export interface CashierShift {
  id: string;
  userId: string;
  warehouseId: string | null;
  status: 'open' | 'closed';
  openingFloat: number | string;
  expectedCash: number | string | null;
  countedCash: number | string | null;
  cashDenominations?: Array<{ denomination: number; count: number }> | null;
  cashDifference: number | string | null;
  openingNote: string | null;
  closingNote: string | null;
  openedAt: string;
  closedAt: string | null;
}

export interface PosShiftNote {
  id: string;
  cashierShiftId: string;
  userId: string;
  note: string;
  createdAt: string;
}

export interface PosPromotion {
  id: string;
  name: string;
  code: string | null;
  promotionType: 'percent' | 'amount' | 'fixed_price' | 'bundle_amount';
  value: number | string;
  productId: string | null;
  bundleItems: Array<{ productId: string; quantity: number }> | null;
  minimumSubtotal: number | string;
  stackable: boolean;
  startsAt: string;
  endsAt: string;
  maxRedemptions: number | null;
  redemptionCount: number;
  active: boolean;
}

export interface PosGiftCard {
  id: string;
  lastFour: string;
  initialBalance: number | string;
  balance: number | string;
  customerId: string | null;
  expiresAt: string | null;
  status: 'active' | 'depleted' | 'void';
  createdAt: string;
  code?: string;
  transactions?: Array<{
    id: string;
    transactionType: 'issue' | 'redeem';
    amount: number | string;
    balanceAfter: number | string;
    saleId: string | null;
    createdAt: string;
  }>;
}

export interface OfflineSubmission {
  id: string;
  userId: string;
  idempotencyKey: string;
  status: 'queued' | 'syncing' | 'submitted' | 'payment_pending' | 'completed' | 'failed' | 'needs_review';
  saleId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  attempts: number;
  createdAt: string;
  sale?: Pick<Sale, 'id' | 'status' | 'paymentReference'> | null;
}

export interface PaymentSettlementRow {
  rowNumber: number;
  externalReference: string;
  paymentMethod: string;
  amount: number | string;
  paidAt?: string | null;
  saleId: string | null;
  status: 'matched' | 'amount_mismatch' | 'unmatched';
  note: string | null;
  providerTransactionId?: string | null;
  providerStatus?: string | null;
  providerSettlementStatus?: string | null;
}

export interface PaymentSettlementImport {
  id: string;
  sourceName: string;
  rowCount: number;
  matchedCount: number;
  unmatchedCount: number;
  importedAt: string;
  providerSyncKey?: string | null;
  rows: PaymentSettlementRow[];
}

export type PaymentDisputeStatus = 'open' | 'submitted' | 'won' | 'lost' | 'withdrawn';

export interface PaymentDispute {
  id: string;
  saleId: string | null;
  paymentReference: string;
  providerReference: string | null;
  paymentMethod: 'qris' | 'edc' | 'card' | 'bank_transfer' | 'other';
  amount: number | string;
  reason: string;
  evidenceSummary: string;
  responseDueAt: string;
  status: PaymentDisputeStatus;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
  history: Array<{
    id: string;
    eventType: 'created' | 'status_changed';
    previousStatus: PaymentDisputeStatus | null;
    status: PaymentDisputeStatus;
    note: string | null;
    createdAt: string;
  }>;
}

export interface SaleVoidRequest {
  id: string;
  saleId: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  approvalStep?: number;
  requiredApprovalSteps?: number;
  firstApprovedBy?: string | null;
  firstApproverName?: string | null;
  firstApprovedAt?: string | null;
  requestedBy: string | null;
  requesterName: string | null;
  decisionBy: string | null;
  deciderName: string | null;
  decisionNote: string | null;
  decisionAt: string | null;
  saleReturnId: string | null;
  sale: { id: string; status: string; total: number | string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface PosTransactionAnomaly {
  eventType: 'refund' | 'void' | 'discount';
  eventId: string;
  saleId: string;
  amount: number | string | null;
  reason: string | null;
  status?: string;
  occurredAt: string;
  explanation: string;
  reviewStatus: 'open' | 'reviewed';
  reviewNote: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

export interface PosAnalytics {
  transactions: number;
  grossSales: number;
  completed: number;
  pending: number;
  failed: number;
  averageSale: number;
  paymentMethods: Record<string, number>;
  channels: Record<string, number>;
  topProducts: Array<{ productName: string; sku: string; quantity: number; revenue: number }>;
  frequentlyBoughtTogether: Array<{
    firstProductName: string;
    firstSku: string;
    secondProductName: string;
    secondSku: string;
    basketCount: number;
    pairedUnits: number;
  }>;
  cancellationTimePatterns: Array<{ dayOfWeek: number; hour: number; transactions: number; voidedValue: number }>;
  metricDefinitions: Array<{ key: string; label: string; definition: string; source: string }>;
}

export interface PosProfitabilityAnalytics {
  grossMarginByCategory: Array<{
    branchName: string;
    category: string;
    netRevenue: number;
    costOfGoods: number;
    grossProfit: number;
    unitsSold: number;
  }>;
  grossMarginByProduct: Array<{
    branchName: string;
    productName: string;
    sku: string;
    unitsSold: number;
    netRevenue: number;
    costOfGoods: number;
    grossProfit: number;
  }>;
  promotionPerformance: Array<{
    branchName: string;
    promotionName: string;
    transactions: number;
    grossRevenue: number;
    costOfGoods: number;
    grossProfit: number;
  }>;
  returnsByReason: Array<{
    branchName: string;
    reason: string;
    category: string;
    returns: number;
    revenueReversed: number;
    costReturned: number;
    restockedCost: number;
  }>;
  exchangePerformance: Array<{
    category: string;
    exchanges: number;
    returnedRevenue: number;
    returnedCost: number;
    replacementRevenue: number;
    replacementCost: number;
  }>;
  shiftJournalReconciliation: Array<{
    shiftId: string;
    userId: string;
    warehouseId: string | null;
    openedAt: string;
    closedAt: string;
    completedSales: number;
    salesTotal: number;
    missingJournals: number;
    unbalancedJournals: number;
  }>;
}

export interface PosBusinessPolicy {
  id: number;
  currencyPerPoint: string;
  spendPerEarnedPoint: string;
  silverTierPoints: number;
  goldTierPoints: number;
  platinumTierPoints: number;
  minimumMarginPercent: string;
  updatedBy: string | null;
  updatedAt: string;
}

export interface PosPriceSimulation {
  productId: string;
  currentPrice: string;
  proposedPrice: string;
  costPrice: string;
  grossProfit: string;
  currentMarginPercent: number | null;
  proposedMarginPercent: number;
  minimumMarginPercent: number;
  belowMinimumMargin: boolean;
  assumptions?: { expectedMonthlyUnits: number; priceElasticity: number };
  currentScenario?: { expectedMonthlyUnits: number; revenue: string; grossProfit: string };
  proposedScenario?: { expectedMonthlyUnits: number; revenue: string; grossProfit: string };
}

export interface LoyaltyReward {
  id: string;
  name: string;
  description: string | null;
  pointsCost: number;
  quota: number;
  redemptionCount: number;
  startsAt: string;
  expiresAt: string | null;
  active: boolean;
}

export interface LoyaltyRewardRedemption {
  id: string;
  rewardId: string;
  customerId: string;
  loyaltyTransactionId: string;
  status: 'pending' | 'fulfilled';
  fulfilledAt: string | null;
  createdAt: string;
  reward?: LoyaltyReward;
  customer?: { id: string; name: string; email: string | null };
}

export interface PosPriceRule {
  id: string;
  productId: string;
  customerId: string | null;
  warehouseId: string | null;
  channel: 'in_store' | 'online' | 'phone' | 'marketplace';
  unitPrice: string;
  minimumQuantity: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  active: boolean;
  createdAt: string;
}

export interface PosPriceQuote {
  productId: string;
  priceRuleId: string;
  unitPrice: string;
  minimumQuantity: number;
}

export interface PosRegister {
  id: string;
  branchId: string;
  branchCode?: string;
  branchName?: string;
  code: string;
  name: string;
  metadata: Record<string, unknown>;
  active: boolean;
}

export interface PosRegisterPreferences {
  registerId: string;
  preferences: Record<string, unknown>;
  updatedAt: string | null;
}

export interface PosRegisterFavorites {
  registerId: string;
  productIds: string[];
  categoryIds: string[];
}

export interface ServiceReadiness {
  status: 'ok' | 'not_ready';
  services: Record<string, boolean>;
}

export interface ApiErrorLogEntry {
  timestamp: string;
  status: number;
  method: string;
  path: string;
  name: string;
}

export interface DatabaseBackupFile {
  fileName: string;
  sizeBytes: number;
  createdAt: string;
}

export interface DatabaseBackupStatus {
  directory: string;
  retentionDays: number;
  backupCron: string;
  restoreTestCron: string;
  timezone: string;
  backups: DatabaseBackupFile[];
}

export interface DatabaseRestoreTestResult {
  backupFileName: string;
  restoredTableCount: number;
  testedAt: string;
}

export interface OperationsMonitoringStatus {
  checkedAt: string;
  integrations: Record<string, { status: string }>;
  queueBacklog: {
    paymentOutbox: number;
    emailOutbox: number;
    notificationOutbox: number;
    total: number;
    threshold: number;
  };
  failedJobs: ApiErrorLogEntry[];
  alerting: { provider: string; enabled: boolean };
}

export interface OfflineCheckout {
  idempotencyKey: string;
  sale: CheckoutRequest;
}

export type PosOfflinePage = PageResponse<OfflineSubmission>;
