import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { InventoryPage } from '../../features/admin/domain/models/inventory.models';
import { PurchaseOrder } from '../../features/admin/domain/models/inventory-workflow.models';

export interface BranchReplenishmentRecommendation {
  sourceBranchId: string; sourceBranchCode: string; sourceBranchName: string;
  sourceWarehouseId: string; sourceWarehouseCode: string; sourceWarehouseName: string;
  destinationBranchId: string; destinationBranchCode: string; destinationBranchName: string;
  destinationWarehouseId: string; destinationWarehouseCode: string; destinationWarehouseName: string;
  itemType: 'product' | 'raw-material'; itemId: string; sku: string | null; itemName: string | null; unit: string | null;
  sourceAvailable: string; destinationAvailable: string; destinationShortage: string; recommendedQuantity: string;
}

export interface ReorderPlanResult {
  createdOrders: PurchaseOrder[];
  skippedItems: number;
  evaluatedItems?: number;
  reason?: 'NO_ACCESSIBLE_WAREHOUSE' | 'NO_REORDER_SETTINGS';
}

@Injectable({ providedIn: 'root' })
export class InventoryReplenishmentApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/inventory';

  getBranchRecommendations(query: { page?: number; limit?: number; minimumQuantity?: number } = {}): Observable<InventoryPage<BranchReplenishmentRecommendation>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) params = params.set(key, String(value));
    }
    return this.http.get<InventoryPage<BranchReplenishmentRecommendation>>(`${this.baseUrl}/planning/replenishment`, { params });
  }

  createDraftPurchaseOrders(warehouseId?: string): Observable<ReorderPlanResult> {
    return this.http.post<ReorderPlanResult>(`${this.baseUrl}/purchase-orders/from-reorder-plan`, warehouseId ? { warehouseId } : {});
  }
}
