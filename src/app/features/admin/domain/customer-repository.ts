import { Observable } from 'rxjs';
import { PageResponse } from '../../../shared/models/pos.models';
import { Customer, CustomerWrite } from './models/customer.models';
import { ResourceListQuery } from './resource-list-query';

export interface CustomerRepository {
  getCustomers(query?: ResourceListQuery): Observable<PageResponse<Customer>>;
  createCustomer(request: CustomerWrite): Observable<Customer>;
  updateCustomer(id: string, request: Partial<CustomerWrite>): Observable<Customer>;
  uploadCustomerImage(id: string, image: File): Observable<Customer>;
  removeCustomerImage(id: string): Observable<Customer>;
  deactivateCustomer(id: string): Observable<void>;
}
