import { Observable } from 'rxjs';
import { PageResponse } from '../../../shared/models/pos.models';
import { Purchase, PurchaseRequest } from './models/purchase.models';
import { ResourceListQuery } from './resource-list-query';

export interface PurchaseRepository {
  getPurchases(query?: ResourceListQuery): Observable<PageResponse<Purchase>>;
  createPurchase(request: PurchaseRequest): Observable<Purchase>;
}
