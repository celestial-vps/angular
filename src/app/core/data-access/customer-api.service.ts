import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { PageResponse } from '../../shared/models/pos.models';
import { Customer, CustomerWrite } from '../../features/admin/domain/models/customer.models';
import { CustomerRepository } from '../../features/admin/domain/customer-repository';
import { ResourceListQuery } from '../../features/admin/domain/resource-list-query';
import { normalizeListQuery } from './resource-list-query';

@Injectable({ providedIn: 'root' })
export class CustomerApiService implements CustomerRepository {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1';

  getCustomers(query: ResourceListQuery = {}): Observable<PageResponse<Customer>> {
    return this.http.post<PageResponse<Customer>>(
      `${this.baseUrl}/customers/q`,
      normalizeListQuery(query),
    );
  }

  createCustomer(request: CustomerWrite): Observable<Customer> {
    return this.http.post<Customer>(`${this.baseUrl}/customers`, request);
  }

  updateCustomer(id: string, request: Partial<CustomerWrite>): Observable<Customer> {
    return this.http.patch<Customer>(`${this.baseUrl}/customers/${id}`, request);
  }

  uploadCustomerImage(id: string, image: File): Observable<Customer> {
    const body = new FormData();
    body.append('image', image);
    return this.http.post<Customer>(`${this.baseUrl}/customers/${id}/image`, body);
  }

  removeCustomerImage(id: string): Observable<Customer> {
    return this.http.delete<Customer>(`${this.baseUrl}/customers/${id}/image`);
  }

  deactivateCustomer(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/customers/${id}`);
  }
}
