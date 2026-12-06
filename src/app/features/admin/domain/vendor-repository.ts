import { Observable } from 'rxjs';
import { PageResponse } from '../../../shared/models/pos.models';
import { Vendor } from './models/vendor.models';
import { ResourceListQuery } from './resource-list-query';

export interface VendorRepository {
  getVendors(query?: ResourceListQuery): Observable<PageResponse<Vendor>>;
  createVendor(request: Omit<Vendor, 'id'>): Observable<Vendor>;
  updateVendor(id: string, request: Partial<Omit<Vendor, 'id'>>): Observable<Vendor>;
  deactivateVendor(id: string): Observable<void>;
}
