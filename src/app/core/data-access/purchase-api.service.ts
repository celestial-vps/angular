import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { PageResponse } from '../../shared/models/pos.models';
import { Purchase, PurchaseRequest } from '../../features/admin/domain/models/purchase.models';
import { PurchaseRepository } from '../../features/admin/domain/purchase-repository';
import { ResourceListQuery } from '../../features/admin/domain/resource-list-query';
import { ApiPurchase, normalizePurchase } from './erp-api-normalizers';
import { normalizeListQuery } from './resource-list-query';

@Injectable({ providedIn: 'root' })
export class PurchaseApiService implements PurchaseRepository {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1';

  getPurchases(query: ResourceListQuery = {}): Observable<PageResponse<Purchase>> {
    return this.http
      .post<PageResponse<ApiPurchase>>(
        `${this.baseUrl}/purchases/q`,
        normalizeListQuery(query),
      )
      .pipe(map((page) => ({ ...page, data: page.data.map(normalizePurchase) })));
  }

  createPurchase(request: PurchaseRequest): Observable<Purchase> {
    return this.http
      .post<ApiPurchase>(`${this.baseUrl}/purchases`, request)
      .pipe(map(normalizePurchase));
  }
}
