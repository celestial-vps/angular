import { Observable } from 'rxjs';
import { PageResponse } from '../../../shared/models/pos.models';
import { InventoryLoss, InventoryLossRequest } from './models/inventory-loss.models';
import { InventoryApproval } from './models/inventory-approval.models';
import { ResourceListQuery } from './resource-list-query';

export interface InventoryLossRepository {
  getInventoryLosses(query?: ResourceListQuery): Observable<PageResponse<InventoryLoss>>;
  createInventoryLoss(request: InventoryLossRequest): Observable<InventoryApproval>;
}
