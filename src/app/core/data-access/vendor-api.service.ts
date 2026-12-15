import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { PageResponse } from '../../shared/models/pos.models';
import { Vendor } from '../../features/admin/domain/models/vendor.models';
import { VendorRepository } from '../../features/admin/domain/vendor-repository';
import { ResourceListQuery } from '../../features/admin/domain/resource-list-query';
import { normalizeListQuery } from './resource-list-query';

type VendorRequest = Omit<Vendor, 'id'>;

@Injectable({ providedIn: 'root' })
export class VendorApiService implements VendorRepository {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1';

  getProductPrice(vendorId: string, productId: string): Observable<{ unitCost: string | number } | null> {
    return this.http.get<{ data: Array<{ productId: string; unitCost: string | number }> }>(`${this.baseUrl}/vendors/${encodeURIComponent(vendorId)}/product-prices`)
      .pipe(map((response) => response.data.find((row) => row.productId === productId) ?? null));
  }

  saveProductPrice(vendorId: string, productId: string, unitCost: string): Observable<unknown> {
    return this.http.put(`${this.baseUrl}/vendors/${encodeURIComponent(vendorId)}/product-prices`, { productId, unitCost });
  }

  getVendors(query: ResourceListQuery = {}): Observable<PageResponse<Vendor>> {
    return this.http.post<PageResponse<Vendor>>(
      `${this.baseUrl}/vendors/q`,
      { ...normalizeListQuery(query), activeOnly: query.activeOnly ?? false },
    );
  }

  createVendor(request: VendorRequest): Observable<Vendor> {
    return this.http.post<Vendor>(`${this.baseUrl}/vendors`, request);
  }

  updateVendor(id: string, request: Partial<VendorRequest>): Observable<Vendor> {
    return this.http.patch<Vendor>(`${this.baseUrl}/vendors/${id}`, request);
  }

  linkPortalAccount(id: string, userId: string | null): Observable<Vendor> {
    return this.http.patch<Vendor>(`${this.baseUrl}/vendors/${id}/portal-access`, { userId });
  }

  deactivateVendor(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/vendors/${id}`);
  }
}
