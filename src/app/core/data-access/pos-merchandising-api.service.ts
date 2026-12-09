import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  CatalogPreviewProduct,
  DisplayStock,
  DisplayStockType,
  MarkdownPolicy,
  MerchandisingProduct,
  ProductReadiness,
  ProductSubstitute,
  QualityHold,
  ShelfInspection,
  ShelfLayout,
  ShelfPlacement,
} from '../../shared/models/pos-merchandising.models';

interface ApiResponse<T> {
  data: T;
}

interface ProductPage {
  data: { id: string; sku: string; name: string; salePrice: number }[];
}

@Injectable({ providedIn: 'root' })
export class PosMerchandisingApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/pos-merchandising';

  listProducts(search = ''): Observable<ProductPage['data']> {
    let params = new HttpParams().set('page', 1).set('limit', 100)
      .set('sortBy', 'name').set('sortOrder', 'asc');
    if (search.trim()) params = params.set('search', search.trim());
    return this.http.get<ProductPage>('/api/v1/products', { params }).pipe(map((response) => response.data));
  }

  listBranchProducts(branchId: string, search = ''): Observable<MerchandisingProduct[]> {
    let params = new HttpParams();
    if (search.trim()) params = params.set('search', search.trim());
    return this.http.get<ApiResponse<MerchandisingProduct[]>>(
      `${this.baseUrl}/branches/${branchId}/products`, { params },
    ).pipe(map((response) => response.data));
  }

  updateStatus(branchId: string, productId: string, input: {
    status: MerchandisingProduct['status'];
    markdownPrice?: number;
    reason: string;
  }): Observable<unknown> {
    return this.http.put<ApiResponse<unknown>>(
      `${this.baseUrl}/branches/${branchId}/products/${productId}/status`, input,
    ).pipe(map((response) => response.data));
  }

  listStatusHistory(branchId: string, productId: string): Observable<{
    id: string; previousStatus: string | null; newStatus: string; markdownPrice: number | null;
    reason: string; changedAt: string;
  }[]> {
    return this.http.get<ApiResponse<{
      id: string; previousStatus: string | null; newStatus: string; markdownPrice: number | null;
      reason: string; changedAt: string;
    }[]>>(`${this.baseUrl}/branches/${branchId}/products/${productId}/history`)
      .pipe(map((response) => response.data));
  }

  listQualityHolds(branchId: string): Observable<QualityHold[]> {
    return this.http.get<ApiResponse<QualityHold[]>>(`${this.baseUrl}/quality-holds`, {
      params: new HttpParams().set('branchId', branchId),
    }).pipe(map((response) => response.data));
  }

  createQualityHold(input: {
    branchId: string; productId: string; itemCondition: QualityHold['itemCondition'];
    quantity: number; reason: string;
  }): Observable<QualityHold> {
    return this.http.post<ApiResponse<QualityHold>>(`${this.baseUrl}/quality-holds`, input)
      .pipe(map((response) => response.data));
  }

  decideQualityHold(id: string, status: 'approved' | 'rejected' | 'cleared', decisionNote: string): Observable<QualityHold> {
    return this.http.patch<ApiResponse<QualityHold>>(`${this.baseUrl}/quality-holds/${id}/decision`, {
      status, decisionNote,
    }).pipe(map((response) => response.data));
  }

  listDisplayStock(branchId: string): Observable<DisplayStock[]> {
    return this.http.get<ApiResponse<DisplayStock[]>>(`${this.baseUrl}/display-stock`, {
      params: new HttpParams().set('branchId', branchId),
    }).pipe(map((response) => response.data));
  }

  setDisplayStock(input: {
    branchId: string; productId: string; stockType?: DisplayStockType; quantity: number; note: string;
  }): Observable<DisplayStock> {
    return this.http.put<ApiResponse<DisplayStock>>(`${this.baseUrl}/display-stock`, input)
      .pipe(map((response) => response.data));
  }

  getMarkdownPolicy(branchId: string): Observable<MarkdownPolicy> {
    return this.http.get<ApiResponse<MarkdownPolicy>>(`${this.baseUrl}/markdown-policy`, {
      params: new HttpParams().set('branchId', branchId),
    }).pipe(map((response) => response.data));
  }

  setMarkdownPolicy(input: Omit<MarkdownPolicy, 'updatedAt'>): Observable<MarkdownPolicy> {
    return this.http.put<ApiResponse<MarkdownPolicy>>(`${this.baseUrl}/markdown-policy`, input)
      .pipe(map((response) => response.data));
  }

  listSubstitutes(branchId: string): Observable<ProductSubstitute[]> {
    return this.http.get<ApiResponse<ProductSubstitute[]>>(`${this.baseUrl}/substitutes`, {
      params: new HttpParams().set('branchId', branchId),
    }).pipe(map((response) => response.data));
  }

  createSubstitute(input: {
    branchId: string; productId: string; substituteProductId: string; reason: string;
  }): Observable<ProductSubstitute> {
    return this.http.post<ApiResponse<ProductSubstitute>>(`${this.baseUrl}/substitutes`, input)
      .pipe(map((response) => response.data));
  }

  deactivateSubstitute(id: string): Observable<unknown> {
    return this.http.post<ApiResponse<unknown>>(`${this.baseUrl}/substitutes/${id}/deactivate`, {})
      .pipe(map((response) => response.data));
  }

  listShelfLayouts(branchId: string): Observable<ShelfLayout[]> {
    return this.http.get<ApiResponse<ShelfLayout[]>>(`${this.baseUrl}/shelf-layouts`, {
      params: new HttpParams().set('branchId', branchId),
    }).pipe(map((response) => response.data));
  }

  createShelfLayout(input: {
    branchId: string; name: string; zone: string; placements: ShelfPlacement[];
  }): Observable<ShelfLayout> {
    return this.http.post<ApiResponse<ShelfLayout>>(`${this.baseUrl}/shelf-layouts`, input)
      .pipe(map((response) => response.data));
  }

  listShelfInspections(id: string): Observable<ShelfInspection[]> {
    return this.http.get<ApiResponse<ShelfInspection[]>>(`${this.baseUrl}/shelf-layouts/${id}/inspections`)
      .pipe(map((response) => response.data));
  }

  createShelfInspection(id: string, checklist: ShelfInspection['checklist'], notes: string): Observable<ShelfInspection> {
    return this.http.post<ApiResponse<ShelfInspection>>(`${this.baseUrl}/shelf-layouts/${id}/inspections`, {
      checklist, notes,
    }).pipe(map((response) => response.data));
  }

  getReadiness(branchId: string, productId: string): Observable<ProductReadiness> {
    return this.http.get<ApiResponse<ProductReadiness>>(
      `${this.baseUrl}/branches/${branchId}/products/${productId}/readiness`,
    ).pipe(map((response) => response.data));
  }

  setReadiness(input: ProductReadiness): Observable<ProductReadiness> {
    return this.http.put<ApiResponse<ProductReadiness>>(`${this.baseUrl}/readiness`, input)
      .pipe(map((response) => response.data));
  }

  previewCatalog(branchId: string, search = ''): Observable<CatalogPreviewProduct[]> {
    let params = new HttpParams().set('branchId', branchId);
    if (search.trim()) params = params.set('search', search.trim());
    return this.http.get<ApiResponse<CatalogPreviewProduct[]>>(`${this.baseUrl}/catalog-preview`, { params })
      .pipe(map((response) => response.data));
  }
}
