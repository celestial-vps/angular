import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { PageResponse } from '../../shared/models/pos.models';
import { InventoryLoss, InventoryLossRequest } from '../../features/admin/domain/models/inventory-loss.models';
import { InventoryApproval } from '../../features/admin/domain/models/inventory-approval.models';
import { InventoryLossRepository } from '../../features/admin/domain/inventory-loss-repository';
import { ResourceListQuery } from '../../features/admin/domain/resource-list-query';
import { ApiInventoryLoss, normalizeInventoryLoss } from './erp-api-normalizers';
import { normalizeListQuery } from './resource-list-query';

@Injectable({ providedIn: 'root' })
export class InventoryLossApiService implements InventoryLossRepository {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1';

  getInventoryLosses(query: ResourceListQuery = {}): Observable<PageResponse<InventoryLoss>> {
    return this.http
      .post<PageResponse<ApiInventoryLoss>>(
        `${this.baseUrl}/inventory-losses/q`,
        normalizeListQuery(query),
      )
      .pipe(map((page) => ({ ...page, data: page.data.map(normalizeInventoryLoss) })));
  }

  createInventoryLoss(request: InventoryLossRequest): Observable<InventoryApproval> {
    return this.http
      .post<{ data: InventoryApproval }>(`${this.baseUrl}/inventory-losses`, request)
      .pipe(map((response) => response.data));
  }
}
