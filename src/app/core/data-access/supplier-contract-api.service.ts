import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { SupplierContract } from '../../features/admin/domain/models/supplier-contract.models';
import { PageResponse } from '../../shared/models/pos.models';

@Injectable({ providedIn: 'root' })
export class SupplierContractApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/supplier-contracts';

  list(): Observable<PageResponse<SupplierContract>> {
    return this.http.get<PageResponse<SupplierContract>>(this.baseUrl, {
      params: new HttpParams().set('page', 1).set('limit', 100),
    });
  }

  create(input: {
    vendorId: string;
    contractNumber: string;
    title: string;
    startDate: string;
    endDate: string;
    paymentTermDays: number;
    notes?: string;
    items: Array<{ itemType: 'product' | 'raw-material'; itemId: string; unitCost: number }>;
  }): Observable<SupplierContract> {
    return this.http.post<SupplierContract>(this.baseUrl, input);
  }

  setStatus(id: string, status: 'active' | 'cancelled'): Observable<SupplierContract> {
    return this.http.patch<SupplierContract>(`${this.baseUrl}/${id}/status`, { status });
  }
}
