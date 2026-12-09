import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { PageResponse } from '../../shared/models/pagination.models';
import { ProductWarrantyClaim, WarrantyClaimStatus } from '../../features/admin/domain/models/product-warranty.models';

@Injectable({ providedIn: 'root' })
export class ProductWarrantyApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/warranty-claims';

  getMine(page = 1, limit = 100): Observable<PageResponse<ProductWarrantyClaim>> {
    return this.http.get<PageResponse<ProductWarrantyClaim>>(`${this.baseUrl}/mine`, {
      params: new HttpParams().set('page', page).set('limit', limit)
    });
  }

  createMine(input: {
    saleId: string;
    saleItemId: string;
    quantity: number;
    issueDescription: string;
  }, idempotencyKey: string): Observable<ProductWarrantyClaim> {
    return this.http.post<ProductWarrantyClaim>(`${this.baseUrl}/mine`, input, {
      headers: new HttpHeaders({ 'Idempotency-Key': idempotencyKey })
    });
  }

  getAll(page = 1, limit = 100, status: WarrantyClaimStatus | 'all' = 'all'): Observable<PageResponse<ProductWarrantyClaim>> {
    return this.http.get<PageResponse<ProductWarrantyClaim>>(this.baseUrl, {
      params: new HttpParams().set('page', page).set('limit', limit).set('status', status)
    });
  }

  updateStatus(id: string, input: {
    status: WarrantyClaimStatus;
    resolutionNotes: string | null;
  }): Observable<ProductWarrantyClaim> {
    return this.http.patch<ProductWarrantyClaim>(`${this.baseUrl}/${id}`, input);
  }
}
