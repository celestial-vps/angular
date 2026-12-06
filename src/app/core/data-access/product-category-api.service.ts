import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { PageResponse } from '../../shared/models/pagination.models';
import { ProductCategory } from '../../features/admin/domain/models/product-category.models';
import { ProductCategoryRepository } from '../../features/admin/domain/product-category-repository';
import { ResourceListQuery } from '../../features/admin/domain/resource-list-query';
import { normalizeListQuery } from './resource-list-query';

@Injectable({ providedIn: 'root' })
export class ProductCategoryApiService implements ProductCategoryRepository {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/product-categories';

  getProductCategories(
    query: ResourceListQuery & { includeInactive?: boolean } = {},
  ): Observable<PageResponse<ProductCategory>> {
    const params = new HttpParams({
      fromObject: {
        ...normalizeListQuery(query),
        includeInactive: query.includeInactive ?? false,
      },
    });
    return this.http.get<PageResponse<ProductCategory>>(this.baseUrl, { params });
  }

  createProductCategory(request: Omit<ProductCategory, 'id'>): Observable<ProductCategory> {
    return this.http.post<ProductCategory>(this.baseUrl, request);
  }

  updateProductCategory(
    id: string,
    request: Partial<Omit<ProductCategory, 'id'>>,
  ): Observable<ProductCategory> {
    return this.http.patch<ProductCategory>(`${this.baseUrl}/${id}`, request);
  }

  deactivateProductCategory(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
