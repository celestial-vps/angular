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
  cashDifference: number | string | null;
  openingNote: string | null;
  closingNote: string | null;
  openedAt: string;
  closedAt: string | null;
}

export interface PosPromotion {
  id: string;
  name: string;
  code: string | null;
  promotionType: 'percent' | 'amount' | 'fixed_price';
  value: number | string;
  productId: string | null;
  minimumSubtotal: number | string;
  startsAt: string;
  endsAt: string;
  maxRedemptions: number | null;
  redemptionCount: number;
  active: boolean;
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
}

export interface PosBusinessPolicy {
  id: number;
  currencyPerPoint: string;
  spendPerEarnedPoint: string;
  silverTierPoints: number;
  goldTierPoints: number;
  platinumTierPoints: number;
  updatedBy: string | null;
  updatedAt: string;
}

export interface PosPriceRule {
  id: string;
  productId: string;
  warehouseId: string | null;
  channel: 'in_store' | 'online' | 'phone' | 'marketplace';
  unitPrice: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  active: boolean;
  createdAt: string;
}

export interface PosPriceQuote {
  productId: string;
  priceRuleId: string;
  unitPrice: string;
}

export interface ServiceReadiness {
  status: 'ok' | 'not_ready';
  services: Record<string, boolean>;
}

export interface OfflineCheckout {
  idempotencyKey: string;
  sale: CheckoutRequest;
}

export type PosOfflinePage = PageResponse<OfflineSubmission>;
