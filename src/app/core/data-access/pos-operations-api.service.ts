import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, throwError } from 'rxjs';
import { PageResponse } from '../../shared/models/pagination.models';
import {
  CashierShift,
  OfflineCheckout,
  OfflineSubmission,
  PaymentSettlementImport,
  PosAnalytics,
  PosBusinessPolicy,
  PosPriceQuote,
  PosPriceRule,
  PosPromotion,
  ServiceReadiness,
} from '../../shared/models/pos-operations.models';

interface ApiResponse<T> {
  data: T;
}

@Injectable({ providedIn: 'root' })
export class PosOperationsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/pos';

  getCurrentShift(): Observable<CashierShift | null> {
    return this.http.get<ApiResponse<CashierShift | null>>(`${this.baseUrl}/shifts/current`).pipe(map((response) => response.data));
  }

  openShift(request: { warehouseId?: string; openingFloat: string; openingNote?: string }): Observable<CashierShift> {
    return this.http.post<ApiResponse<CashierShift>>(`${this.baseUrl}/shifts`, request).pipe(map((response) => response.data));
  }

  closeShift(id: string, request: { countedCash: string; closingNote?: string }): Observable<CashierShift> {
    return this.http.post<ApiResponse<CashierShift>>(`${this.baseUrl}/shifts/${id}/close`, request).pipe(map((response) => response.data));
  }

  getShifts(page = 1, limit = 20): Observable<PageResponse<CashierShift>> {
    return this.http.get<ApiResponse<PageResponse<CashierShift>>>(`${this.baseUrl}/shifts`, {
      params: new HttpParams().set('page', page).set('limit', limit),
    }).pipe(map((response) => response.data));
  }

  getActivePromotions(): Observable<PosPromotion[]> {
    return this.http.get<ApiResponse<PosPromotion[]>>(`${this.baseUrl}/promotions/active`).pipe(map((response) => response.data));
  }

  getPromotions(): Observable<PosPromotion[]> {
    return this.http.get<ApiResponse<PosPromotion[]>>(`${this.baseUrl}/promotions`).pipe(map((response) => response.data));
  }

  createPromotion(request: {
    name: string;
    code?: string;
    promotionType: 'percent' | 'amount' | 'fixed_price';
    value: string;
    productId?: string;
    minimumSubtotal: string;
    startsAt: string;
    endsAt: string;
    maxRedemptions?: number | null;
  }): Observable<PosPromotion> {
    return this.http.post<ApiResponse<PosPromotion>>(`${this.baseUrl}/promotions`, request).pipe(map((response) => response.data));
  }

  getBusinessPolicy(): Observable<PosBusinessPolicy> {
    return this.http.get<ApiResponse<PosBusinessPolicy>>(`${this.baseUrl}/business-policy`)
      .pipe(map((response) => response.data));
  }

  updateBusinessPolicy(request: Omit<PosBusinessPolicy, 'id' | 'updatedBy' | 'updatedAt'>): Observable<PosBusinessPolicy> {
    return this.http.patch<ApiResponse<PosBusinessPolicy>>(`${this.baseUrl}/business-policy`, request)
      .pipe(map((response) => response.data));
  }

  getPriceRules(page = 1, limit = 100): Observable<PageResponse<PosPriceRule>> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http.get<ApiResponse<PageResponse<PosPriceRule>>>(`${this.baseUrl}/price-rules`, { params })
      .pipe(map((response) => response.data));
  }

  createPriceRule(request: {
    productId: string;
    warehouseId?: string;
    channel: PosPriceRule['channel'];
    unitPrice: string;
    effectiveFrom: string;
    effectiveTo?: string | null;
  }): Observable<PosPriceRule> {
    return this.http.post<ApiResponse<PosPriceRule>>(`${this.baseUrl}/price-rules`, request)
      .pipe(map((response) => response.data));
  }

  archivePriceRule(id: string): Observable<PosPriceRule> {
    return this.http.post<ApiResponse<PosPriceRule>>(`${this.baseUrl}/price-rules/${id}/archive`, {})
      .pipe(map((response) => response.data));
  }

  quoteCurrentPrices(request: {
    productIds: string[];
    warehouseId?: string;
    channel: PosPriceRule['channel'];
  }): Observable<PosPriceQuote[]> {
    return this.http.post<ApiResponse<PosPriceQuote[]>>(`${this.baseUrl}/price-rules/quote`, request)
      .pipe(map((response) => response.data));
  }

  enqueueOfflineSale(request: OfflineCheckout): Observable<OfflineSubmission> {
    return this.http.post<ApiResponse<OfflineSubmission>>(`${this.baseUrl}/offline-queue`, request).pipe(map((response) => response.data));
  }

  syncOfflineSale(id: string): Observable<OfflineSubmission> {
    return this.http.post<ApiResponse<OfflineSubmission>>(`${this.baseUrl}/offline-queue/${id}/sync`, {}).pipe(map((response) => response.data));
  }

  getOfflineSubmissions(page = 1, limit = 20): Observable<PageResponse<OfflineSubmission>> {
    return this.http.get<ApiResponse<PageResponse<OfflineSubmission>>>(`${this.baseUrl}/offline-queue`, {
      params: new HttpParams().set('page', page).set('limit', limit),
    }).pipe(map((response) => response.data));
  }

  importSettlementCsv(sourceName: string, csv: string): Observable<PaymentSettlementImport> {
    return this.http.post<ApiResponse<PaymentSettlementImport>>(`${this.baseUrl}/settlements/imports`, {
      sourceName,
      csv,
    }).pipe(map((response) => response.data));
  }

  syncXenditSettlements(request: {
    from: string;
    to: string;
    idempotencyKey: string;
  }): Observable<PaymentSettlementImport> {
    return this.http.post<ApiResponse<PaymentSettlementImport>>(`${this.baseUrl}/settlements/xendit-sync`, request)
      .pipe(map((response) => response.data));
  }

  getSettlementImports(): Observable<PaymentSettlementImport[]> {
    return this.http.get<ApiResponse<PaymentSettlementImport[]>>(`${this.baseUrl}/settlements/imports`).pipe(map((response) => response.data));
  }

  getAnalytics(from: string, to: string): Observable<PosAnalytics> {
    const params = new HttpParams().set('from', from).set('to', to);
    return this.http.get<ApiResponse<PosAnalytics>>(`${this.baseUrl}/analytics`, { params }).pipe(map((response) => response.data));
  }

  getReadiness(): Observable<ServiceReadiness> {
    return this.http.get<ApiResponse<ServiceReadiness>>('/health/ready').pipe(
      map((response) => response.data),
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 503 && error.error?.data?.services) {
          return of(error.error.data as ServiceReadiness);
        }
        return throwError(() => error);
      }),
    );
  }
}
