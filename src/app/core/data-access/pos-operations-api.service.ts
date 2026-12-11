import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, throwError } from 'rxjs';
import { PageResponse } from '../../shared/models/pagination.models';
import { ParkedCart } from './offline-checkout-store.service';
import { Sale } from '../../shared/models/sales.models';
import {
  CashierShift,
  PosShiftNote,
  ApiErrorLogEntry,
  LoyaltyReward,
  LoyaltyRewardRedemption,
  DatabaseBackupFile,
  DatabaseBackupStatus,
  DatabaseRestoreTestResult,
  OperationsMonitoringStatus,
  OfflineCheckout,
  OfflineSubmission,
  PaymentDispute,
  PaymentDisputeStatus,
  PaymentSettlementImport,
  PosTransactionAnomaly,
  PosAnalytics,
  PosProfitabilityAnalytics,
  PosBusinessPolicy,
  PosGiftCard,
  PosPriceQuote,
  PosPriceRule,
  PosPriceSimulation,
  PosPromotion,
  PosRegister,
  PosRegisterFavorites,
  PosRegisterPreferences,
  SaleVoidRequest,
  ServiceReadiness,
} from '../../shared/models/pos-operations.models';

interface ApiEnvelope<T> {
  message: string;
  data: T;
}

type ApiResponse<T> = T | ApiEnvelope<T>;

export interface SaleHandoffTarget { shiftId: string; cashierId: string; cashierName: string; warehouseId: string; warehouseName: string; branchId: string; branchName: string; openedAt: string; }
export interface SaleHandoffRecord { id: string; saleId: string; fromShiftId: string | null; fromCashier: string | null; toShiftId: string; toCashierId: string; toCashier: string; transferredByName: string; reason: string; status: 'pending' | 'accepted' | 'rejected'; decidedByName?: string | null; decidedAt?: string | null; decisionNote?: string | null; transferredAt: string; }
export interface PendingSaleHandoff { id: string; saleId: string; total: number; saleCreatedAt: string; reason: string; requestedAt: string; fromShiftId: string; fromCashier: string | null; toCashier: string; warehouseName: string; }
export interface SaleInternalNote { id: string; saleId: string; note: string; createdBy: string; createdByName?: string; createdAt: string; }

const isApiEnvelope = <T>(response: ApiResponse<T>): response is ApiEnvelope<T> =>
  typeof response === 'object' &&
  response !== null &&
  'message' in response &&
  response.message === 'Success' &&
  'data' in response;

const unwrapApiResponse = <T>(response: ApiResponse<T>): T =>
  isApiEnvelope(response) ? response.data : response;

@Injectable({ providedIn: 'root' })
export class PosOperationsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/pos';
  private readonly loyaltyUrl = '/api/v1/loyalty';
  private readonly salesUrl = '/api/v1/sales';
  private readonly registersUrl = `${this.baseUrl}/registers`;

  searchSales(query: string, limit = 20): Observable<Sale[]> {
    const params = new HttpParams().set('q', query.trim()).set('limit', limit);
    return this.http.get<ApiResponse<Sale[]>>(`${this.salesUrl}/search`, { params }).pipe(map(unwrapApiResponse));
  }

  resendSaleReceipt(saleId: string): Observable<{ saleId: string; status: 'queued' }> {
    return this.http.post<ApiResponse<{ saleId: string; status: 'queued' }>>(
      `${this.salesUrl}/${encodeURIComponent(saleId)}/receipt/resend`, {},
    ).pipe(map(unwrapApiResponse));
  }

  listCashierDrafts(userId: string): Observable<ParkedCart[]> {
    return this.http.get<ApiResponse<Array<{
      id: string; name: string; warehouseId: string; draft: Omit<ParkedCart, 'id' | 'name' | 'userId' | 'warehouseId'>;
      createdAt: string; createdByName?: string;
    }>>>(`${this.baseUrl}/cashier-drafts`).pipe(
      map(unwrapApiResponse),
      map((rows) => rows.map((row) => ({
        ...row.draft,
        id: row.id,
        name: row.name,
        userId,
        warehouseId: row.warehouseId,
        createdAt: row.createdAt,
        ownerName: row.createdByName,
      }))),
    );
  }

  saveCashierDraft(cart: ParkedCart): Observable<ParkedCart> {
    const { userId: _userId, ...input } = cart;
    return this.http.post<ApiResponse<{
      id: string; name: string; warehouseId: string; draft: Omit<ParkedCart, 'id' | 'name' | 'userId' | 'warehouseId'>;
      createdAt: string; createdByName: string;
    }>>(`${this.baseUrl}/cashier-drafts`, input).pipe(
      map(unwrapApiResponse),
      map((row) => ({ ...row.draft, id: row.id, name: row.name, userId: cart.userId,
        warehouseId: row.warehouseId, createdAt: row.createdAt, ownerName: row.createdByName })),
    );
  }

  deleteCashierDraft(id: string): Observable<{ deleted: boolean }> {
    return this.http.delete<ApiResponse<{ deleted: boolean }>>(`${this.baseUrl}/cashier-drafts/${id}`)
      .pipe(map(unwrapApiResponse));
  }

  listRegisters(): Observable<PosRegister[]> {
    return this.http.get<ApiResponse<PosRegister[]>>(this.registersUrl).pipe(map(unwrapApiResponse));
  }

  createRegister(input: {
    branchId: string;
    code: string;
    name: string;
    metadata?: Record<string, unknown>;
  }): Observable<PosRegister> {
    return this.http.post<ApiResponse<PosRegister>>(this.registersUrl, input).pipe(map(unwrapApiResponse));
  }

  updateRegister(id: string, input: Partial<{
    branchId: string;
    code: string;
    name: string;
    metadata: Record<string, unknown>;
  }>): Observable<PosRegister> {
    return this.http.patch<ApiResponse<PosRegister>>(`${this.registersUrl}/${id}`, input).pipe(map(unwrapApiResponse));
  }

  deactivateRegister(id: string): Observable<PosRegister> {
    return this.http.post<ApiResponse<PosRegister>>(`${this.registersUrl}/${id}/deactivate`, {}).pipe(map(unwrapApiResponse));
  }

  getRegisterPreferences(registerId: string): Observable<PosRegisterPreferences> {
    return this.http.get<ApiResponse<PosRegisterPreferences>>(`${this.registersUrl}/${registerId}/preferences`)
      .pipe(map(unwrapApiResponse));
  }

  updateRegisterPreferences(registerId: string, preferences: Record<string, unknown>): Observable<PosRegisterPreferences> {
    return this.http.put<ApiResponse<PosRegisterPreferences>>(`${this.registersUrl}/${registerId}/preferences`, { preferences })
      .pipe(map(unwrapApiResponse));
  }

  getRegisterPeripherals(registerId: string): Observable<{ registerId: string; peripherals: Array<Record<string, unknown>> }> {
    return this.http.get<ApiResponse<{ registerId: string; peripherals: Array<Record<string, unknown>> }>>(`${this.registersUrl}/${registerId}/peripherals`).pipe(map(unwrapApiResponse));
  }
  updateRegisterPeripherals(registerId: string, peripherals: Array<Record<string, unknown>>): Observable<{ registerId: string; peripherals: Array<Record<string, unknown>> }> {
    return this.http.put<ApiResponse<{ registerId: string; peripherals: Array<Record<string, unknown>> }>>(`${this.registersUrl}/${registerId}/peripherals`, { peripherals }).pipe(map(unwrapApiResponse));
  }

  getRegisterFavorites(registerId: string): Observable<PosRegisterFavorites> {
    return this.http.get<ApiResponse<PosRegisterFavorites>>(`${this.registersUrl}/${registerId}/favorites`)
      .pipe(map(unwrapApiResponse));
  }

  updateRegisterFavorites(registerId: string, favorites: {
    productIds: string[];
    categoryIds: string[];
  }): Observable<PosRegisterFavorites> {
    return this.http.put<ApiResponse<PosRegisterFavorites>>(`${this.registersUrl}/${registerId}/favorites`, favorites)
      .pipe(map(unwrapApiResponse));
  }

  requestSaleVoid(saleId: string, reason: string): Observable<SaleVoidRequest> {
    return this.http.post<ApiResponse<SaleVoidRequest>>(`${this.salesUrl}/${saleId}/void-requests`, { reason })
      .pipe(map(unwrapApiResponse));
  }

  getSaleVoidRequests(status: 'all' | 'pending' | 'approved' | 'rejected' = 'pending'): Observable<PageResponse<SaleVoidRequest>> {
    const params = new HttpParams().set('page', 1).set('limit', 100).set('status', status);
    return this.http.get<ApiResponse<PageResponse<SaleVoidRequest>>>(`${this.salesUrl}/void-requests`, { params })
      .pipe(map(unwrapApiResponse));
  }

  decideSaleVoidRequest(id: string, request: {
    status: 'approved' | 'rejected';
    decisionNote: string;
  }): Observable<SaleVoidRequest> {
    return this.http.patch<ApiResponse<SaleVoidRequest>>(`${this.salesUrl}/void-requests/${id}/decision`, request)
      .pipe(map(unwrapApiResponse));
  }

  getTransactionAnomalies(status: 'all' | 'open' | 'reviewed' = 'open'): Observable<PageResponse<PosTransactionAnomaly>> {
    const params = new HttpParams().set('page', 1).set('limit', 100).set('status', status);
    return this.http.get<ApiResponse<PageResponse<PosTransactionAnomaly>>>(`${this.salesUrl}/anomaly-review`, { params })
      .pipe(map(unwrapApiResponse));
  }

  getSaleHandoffTargets(): Observable<SaleHandoffTarget[]> {
    return this.http.get<ApiResponse<SaleHandoffTarget[]>>(`${this.salesUrl}/handoff-targets`).pipe(map(unwrapApiResponse));
  }

  handoffSale(saleId: string, request: { toShiftId: string; reason: string }): Observable<SaleHandoffRecord> {
    return this.http.post<ApiResponse<SaleHandoffRecord>>(`${this.salesUrl}/${encodeURIComponent(saleId)}/handoff`, request).pipe(map(unwrapApiResponse));
  }

  decideSaleHandoff(handoffId: string, decision: 'accepted' | 'rejected', decisionNote = ''): Observable<Pick<SaleHandoffRecord, 'id' | 'saleId' | 'status' | 'decidedAt' | 'decisionNote'>> {
    return this.http.patch<ApiResponse<Pick<SaleHandoffRecord, 'id' | 'saleId' | 'status' | 'decidedAt' | 'decisionNote'>>>(
      `${this.salesUrl}/handoffs/${encodeURIComponent(handoffId)}/decision`, { decision, decisionNote }
    ).pipe(map(unwrapApiResponse));
  }

  getPendingSaleHandoffs(): Observable<PendingSaleHandoff[]> {
    return this.http.get<ApiResponse<PendingSaleHandoff[]>>(`${this.salesUrl}/handoffs/pending`).pipe(map(unwrapApiResponse));
  }

  getSaleHandoffs(saleId: string): Observable<SaleHandoffRecord[]> {
    return this.http.get<ApiResponse<SaleHandoffRecord[]>>(`${this.salesUrl}/${encodeURIComponent(saleId)}/handoffs`).pipe(map(unwrapApiResponse));
  }

  getSaleInternalNotes(saleId: string): Observable<SaleInternalNote[]> {
    return this.http.get<ApiResponse<SaleInternalNote[]>>(`${this.salesUrl}/${encodeURIComponent(saleId)}/internal-notes`).pipe(map(unwrapApiResponse));
  }

  addSaleInternalNote(saleId: string, note: string): Observable<SaleInternalNote> {
    return this.http.post<ApiResponse<SaleInternalNote>>(`${this.salesUrl}/${encodeURIComponent(saleId)}/internal-notes`, { note }).pipe(map(unwrapApiResponse));
  }

  reviewTransactionAnomaly(request: {
    eventType: PosTransactionAnomaly['eventType'];
    eventId: string;
    status: 'open' | 'reviewed';
    note: string;
  }): Observable<Pick<PosTransactionAnomaly, 'eventType' | 'eventId' | 'reviewStatus' | 'reviewNote' | 'reviewedBy' | 'reviewedAt'>> {
    return this.http.patch<ApiResponse<{
      eventType: PosTransactionAnomaly['eventType'];
      eventId: string;
      status: 'open' | 'reviewed';
      note: string;
      reviewedBy: string | null;
      reviewedAt: string | null;
    }>>(`${this.salesUrl}/anomaly-review`, request).pipe(map(unwrapApiResponse)).pipe(map((result) => ({
      eventType: result.eventType,
      eventId: result.eventId,
      reviewStatus: result.status,
      reviewNote: result.note,
      reviewedBy: result.reviewedBy,
      reviewedAt: result.reviewedAt
    })));
  }

  getCurrentShift(): Observable<CashierShift | null> {
    return this.http.get<ApiResponse<CashierShift | null>>(`${this.baseUrl}/shifts/current`).pipe(map(unwrapApiResponse));
  }

  getShiftNotes(shiftId: string): Observable<PosShiftNote[]> {
    return this.http.get<ApiResponse<PosShiftNote[]>>(`${this.baseUrl}/shifts/${encodeURIComponent(shiftId)}/notes`).pipe(map(unwrapApiResponse));
  }

  createShiftNote(shiftId: string, note: string): Observable<PosShiftNote> {
    return this.http.post<ApiResponse<PosShiftNote>>(
      `${this.baseUrl}/shifts/${encodeURIComponent(shiftId)}/notes`, { note },
    ).pipe(map(unwrapApiResponse));
  }

  openShift(request: { warehouseId?: string; openingFloat: string; openingNote?: string }): Observable<CashierShift> {
    return this.http.post<ApiResponse<CashierShift>>(`${this.baseUrl}/shifts`, request).pipe(map(unwrapApiResponse));
  }

  closeShift(id: string, request: {
    countedCash: string;
    cashDenominations?: Array<{ denomination: number; count: number }>;
    closingNote?: string;
  }): Observable<CashierShift> {
    return this.http.post<ApiResponse<CashierShift>>(`${this.baseUrl}/shifts/${id}/close`, request).pipe(map(unwrapApiResponse));
  }

  getShifts(page = 1, limit = 20): Observable<PageResponse<CashierShift>> {
    return this.http.get<ApiResponse<PageResponse<CashierShift>>>(`${this.baseUrl}/shifts`, {
      params: new HttpParams().set('page', page).set('limit', limit),
    }).pipe(map(unwrapApiResponse));
  }

  getActivePromotions(): Observable<PosPromotion[]> {
    return this.http.get<ApiResponse<PosPromotion[]>>(`${this.baseUrl}/promotions/active`).pipe(
      map(unwrapApiResponse),
      map((promotions) => {
        if (!Array.isArray(promotions)) {
          throw new Error('Invalid active promotions response: expected an array.');
        }
        return promotions;
      }),
    );
  }

  getPromotions(): Observable<PosPromotion[]> {
    return this.http.get<ApiResponse<PosPromotion[]>>(`${this.baseUrl}/promotions`).pipe(map(unwrapApiResponse));
  }

  createPromotion(request: {
    name: string;
    code?: string;
    promotionType: 'percent' | 'amount' | 'fixed_price' | 'bundle_amount';
    value: string;
    productId?: string;
    bundleItems?: Array<{ productId: string; quantity: number }>;
    minimumSubtotal: string;
    stackable: boolean;
    startsAt: string;
    endsAt: string;
    maxRedemptions?: number | null;
  }): Observable<PosPromotion> {
    return this.http.post<ApiResponse<PosPromotion>>(`${this.baseUrl}/promotions`, request).pipe(map(unwrapApiResponse));
  }

  issueGiftCard(request: {
    amount: string;
    expiresAt?: string;
    customerId?: string;
    paymentMethod: 'cash' | 'qris' | 'edc';
    paymentConfirmed: boolean;
  }): Observable<PosGiftCard> {
    return this.http.post<ApiResponse<PosGiftCard>>(`${this.baseUrl}/gift-cards`, request).pipe(map(unwrapApiResponse));
  }

  getGiftCards(page = 1, limit = 100): Observable<PageResponse<PosGiftCard>> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http.get<ApiResponse<PageResponse<PosGiftCard>>>(`${this.baseUrl}/gift-cards`, { params })
      .pipe(map(unwrapApiResponse));
  }

  getGiftCardHistory(id: string): Observable<PosGiftCard> {
    return this.http.get<ApiResponse<PosGiftCard>>(`${this.baseUrl}/gift-cards/${id}`)
      .pipe(map(unwrapApiResponse));
  }

  lookupGiftCard(code: string): Observable<PosGiftCard> {
    return this.http.post<ApiResponse<PosGiftCard>>(`${this.baseUrl}/gift-cards/lookup`, { code })
      .pipe(map(unwrapApiResponse));
  }

  getBusinessPolicy(): Observable<PosBusinessPolicy> {
    return this.http.get<ApiResponse<PosBusinessPolicy>>(`${this.baseUrl}/business-policy`)
      .pipe(map(unwrapApiResponse));
  }

  updateBusinessPolicy(request: Omit<PosBusinessPolicy, 'id' | 'updatedBy' | 'updatedAt'>): Observable<PosBusinessPolicy> {
    return this.http.patch<ApiResponse<PosBusinessPolicy>>(`${this.baseUrl}/business-policy`, request)
      .pipe(map(unwrapApiResponse));
  }

  simulatePriceChange(request: {
    productId: string;
    unitPrice: string;
    expectedMonthlyUnits?: number;
    priceElasticity?: number;
  }): Observable<PosPriceSimulation> {
    return this.http.post<ApiResponse<PosPriceSimulation>>(`${this.baseUrl}/price-rules/simulate`, request)
      .pipe(map(unwrapApiResponse));
  }

  getLoyaltyRewards(page = 1, limit = 100): Observable<PageResponse<LoyaltyReward>> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http.get<ApiResponse<PageResponse<LoyaltyReward>>>(`${this.loyaltyUrl}/rewards`, { params })
      .pipe(map(unwrapApiResponse));
  }

  createLoyaltyReward(request: {
    name: string;
    description?: string;
    pointsCost: number;
    quota: number;
    startsAt: string;
    expiresAt?: string | null;
  }): Observable<LoyaltyReward> {
    return this.http.post<ApiResponse<LoyaltyReward>>(`${this.loyaltyUrl}/rewards`, request)
      .pipe(map(unwrapApiResponse));
  }

  updateLoyaltyReward(id: string, request: Partial<Pick<LoyaltyReward, 'name' | 'description' | 'pointsCost' | 'quota' | 'startsAt' | 'expiresAt' | 'active'>>): Observable<LoyaltyReward> {
    return this.http.patch<ApiResponse<LoyaltyReward>>(`${this.loyaltyUrl}/rewards/${id}`, request)
      .pipe(map(unwrapApiResponse));
  }

  redeemLoyaltyReward(id: string, idempotencyKey: string): Observable<LoyaltyRewardRedemption> {
    return this.http.post<ApiResponse<LoyaltyRewardRedemption>>(
      `${this.loyaltyUrl}/rewards/${id}/redeem`,
      { idempotencyKey },
    ).pipe(map(unwrapApiResponse));
  }

  getMyLoyaltyRedemptions(page = 1, limit = 100): Observable<PageResponse<LoyaltyRewardRedemption>> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http.get<ApiResponse<PageResponse<LoyaltyRewardRedemption>>>(`${this.loyaltyUrl}/redemptions/me`, { params })
      .pipe(map(unwrapApiResponse));
  }

  getLoyaltyRedemptions(page = 1, limit = 100): Observable<PageResponse<LoyaltyRewardRedemption>> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http.get<ApiResponse<PageResponse<LoyaltyRewardRedemption>>>(`${this.loyaltyUrl}/redemptions`, { params })
      .pipe(map(unwrapApiResponse));
  }

  fulfillLoyaltyRedemption(id: string): Observable<LoyaltyRewardRedemption> {
    return this.http.patch<ApiResponse<LoyaltyRewardRedemption>>(
      `${this.loyaltyUrl}/redemptions/${id}/fulfill`,
      {},
    ).pipe(map(unwrapApiResponse));
  }

  getPriceRules(page = 1, limit = 100): Observable<PageResponse<PosPriceRule>> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http.get<ApiResponse<PageResponse<PosPriceRule>>>(`${this.baseUrl}/price-rules`, { params })
      .pipe(map(unwrapApiResponse));
  }

  createPriceRule(request: {
    productId: string;
    customerId?: string;
    warehouseId?: string;
    channel: PosPriceRule['channel'];
    unitPrice: string;
    minimumQuantity: number;
    effectiveFrom: string;
    effectiveTo?: string | null;
  }): Observable<PosPriceRule> {
    return this.http.post<ApiResponse<PosPriceRule>>(`${this.baseUrl}/price-rules`, request)
      .pipe(map(unwrapApiResponse));
  }

  archivePriceRule(id: string): Observable<PosPriceRule> {
    return this.http.post<ApiResponse<PosPriceRule>>(`${this.baseUrl}/price-rules/${id}/archive`, {})
    .pipe(map(unwrapApiResponse));
  }

  quoteCurrentPrices(request: {
    productIds: string[];
    customerId?: string;
    warehouseId?: string;
    channel: PosPriceRule['channel'];
  }): Observable<PosPriceQuote[]> {
    return this.http.post<ApiResponse<PosPriceQuote[]>>(`${this.baseUrl}/price-rules/quote`, request)
      .pipe(map(unwrapApiResponse));
  }

  enqueueOfflineSale(request: OfflineCheckout): Observable<OfflineSubmission> {
    return this.http.post<ApiResponse<OfflineSubmission>>(`${this.baseUrl}/offline-queue`, request).pipe(map(unwrapApiResponse));
  }

  syncOfflineSale(id: string): Observable<OfflineSubmission> {
    return this.http.post<ApiResponse<OfflineSubmission>>(`${this.baseUrl}/offline-queue/${id}/sync`, {}).pipe(map(unwrapApiResponse));
  }

  getOfflineSubmissions(page = 1, limit = 20): Observable<PageResponse<OfflineSubmission>> {
    return this.http.get<ApiResponse<PageResponse<OfflineSubmission>>>(`${this.baseUrl}/offline-queue`, {
      params: new HttpParams().set('page', page).set('limit', limit),
    }).pipe(map(unwrapApiResponse));
  }

  importSettlementCsv(sourceName: string, csv: string): Observable<PaymentSettlementImport> {
    return this.http.post<ApiResponse<PaymentSettlementImport>>(`${this.baseUrl}/settlements/imports`, {
      sourceName,
      csv,
    }).pipe(map(unwrapApiResponse));
  }

  syncXenditSettlements(request: {
    from: string;
    to: string;
    idempotencyKey: string;
  }): Observable<PaymentSettlementImport> {
    return this.http.post<ApiResponse<PaymentSettlementImport>>(`${this.baseUrl}/settlements/xendit-sync`, request)
      .pipe(map(unwrapApiResponse));
  }

  getSettlementImports(): Observable<PaymentSettlementImport[]> {
    return this.http.get<ApiResponse<PaymentSettlementImport[]>>(`${this.baseUrl}/settlements/imports`).pipe(map(unwrapApiResponse));
  }

  getPaymentDisputes(page = 1, limit = 100): Observable<PageResponse<PaymentDispute>> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http.get<ApiResponse<PageResponse<PaymentDispute>>>(`${this.baseUrl}/payment-disputes`, { params })
      .pipe(map(unwrapApiResponse));
  }

  createPaymentDispute(request: {
    saleId?: string;
    paymentReference: string;
    providerReference?: string;
    paymentMethod: PaymentDispute['paymentMethod'];
    amount: string;
    reason: string;
    evidenceSummary: string;
    responseDueAt: string;
  }): Observable<PaymentDispute> {
    return this.http.post<ApiResponse<PaymentDispute>>(`${this.baseUrl}/payment-disputes`, request)
      .pipe(map(unwrapApiResponse));
  }

  changePaymentDisputeStatus(id: string, request: {
    status: Exclude<PaymentDisputeStatus, 'open'>;
    resolutionNote?: string;
  }): Observable<PaymentDispute> {
    return this.http.patch<ApiResponse<PaymentDispute>>(`${this.baseUrl}/payment-disputes/${id}/status`, request)
      .pipe(map(unwrapApiResponse));
  }

  getAnalytics(from: string, to: string): Observable<PosAnalytics> {
    const params = new HttpParams().set('from', from).set('to', to);
    return this.http.get<ApiResponse<PosAnalytics>>(`${this.baseUrl}/analytics`, { params }).pipe(map(unwrapApiResponse));
  }

  getProfitabilityAnalytics(from: string, to: string): Observable<PosProfitabilityAnalytics> {
    const params = new HttpParams().set('from', from).set('to', to);
    return this.http.get<ApiResponse<PosProfitabilityAnalytics>>(`${this.baseUrl}/analytics/profitability`, { params })
      .pipe(map(unwrapApiResponse));
  }

  getReadiness(): Observable<ServiceReadiness> {
    return this.http.get<ApiResponse<ServiceReadiness>>('/health/ready').pipe(
      map(unwrapApiResponse),
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 503 && error.error?.data?.services) {
          return of(error.error.data as ServiceReadiness);
        }
        return throwError(() => error);
      }),
    );
  }

  getRecentErrors(): Observable<ApiErrorLogEntry[]> {
    return this.http.get<ApiResponse<ApiErrorLogEntry[]>>('/api/v1/monitoring/errors')
      .pipe(map(unwrapApiResponse));
  }

  getOperationsMonitoringStatus(): Observable<OperationsMonitoringStatus> {
    return this.http.get<ApiResponse<OperationsMonitoringStatus>>('/api/v1/monitoring/status')
      .pipe(map(unwrapApiResponse));
  }

  sendOperationsAlertTest(): Observable<{ provider: string; delivered: boolean }> {
    return this.http.post<ApiResponse<{ provider: string; delivered: boolean }>>(
      '/api/v1/monitoring/alerts/test',
      {},
    ).pipe(map(unwrapApiResponse));
  }

  exportAuditLogs(from: string, to: string): Observable<Blob> {
    const params = new HttpParams().set('from', from).set('to', to);
    return this.http.get('/api/v1/audit-logs/export.csv', { params, responseType: 'blob' });
  }

  getDatabaseBackupStatus(): Observable<DatabaseBackupStatus> {
    return this.http.get<ApiResponse<DatabaseBackupStatus>>('/api/v1/monitoring/backups')
      .pipe(map(unwrapApiResponse));
  }

  createDatabaseBackup(): Observable<DatabaseBackupFile> {
    return this.http.post<ApiResponse<DatabaseBackupFile>>('/api/v1/monitoring/backups', {})
      .pipe(map(unwrapApiResponse));
  }

  testDatabaseBackupRestore(): Observable<DatabaseRestoreTestResult> {
    return this.http.post<ApiResponse<DatabaseRestoreTestResult>>('/api/v1/monitoring/backups/restore-test', {})
      .pipe(map(unwrapApiResponse));
  }
}
