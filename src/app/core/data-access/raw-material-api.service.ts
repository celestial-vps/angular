import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { PageResponse } from '../../shared/models/pos.models';
import { RawMaterial, SupplierCostChangeRequest } from '../../features/admin/domain/models/raw-material.models';
import { RawMaterialRepository } from '../../features/admin/domain/raw-material-repository';
import { ResourceListQuery } from '../../features/admin/domain/resource-list-query';
import { ApiRawMaterial, normalizeRawMaterial } from './erp-api-normalizers';
import { normalizeListQuery } from './resource-list-query';

type RawMaterialRequest = Omit<RawMaterial, 'id'>;

@Injectable({ providedIn: 'root' })
export class RawMaterialApiService implements RawMaterialRepository {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1';

  getRawMaterials(query: ResourceListQuery = {}): Observable<PageResponse<RawMaterial>> {
    return this.http
      .post<PageResponse<ApiRawMaterial>>(
        `${this.baseUrl}/raw-materials/q`,
        normalizeListQuery(query),
      )
      .pipe(map((page) => ({ ...page, data: page.data.map(normalizeRawMaterial) })));
  }

  createRawMaterial(request: RawMaterialRequest): Observable<RawMaterial> {
    return this.http
      .post<ApiRawMaterial>(`${this.baseUrl}/raw-materials`, request)
      .pipe(map(normalizeRawMaterial));
  }

  updateRawMaterial(id: string, request: Partial<RawMaterialRequest>): Observable<RawMaterial> {
    return this.http
      .patch<ApiRawMaterial>(`${this.baseUrl}/raw-materials/${id}`, request)
      .pipe(map(normalizeRawMaterial));
  }

  deactivateRawMaterial(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/raw-materials/${id}`);
  }

  getSupplierCostChanges(): Observable<SupplierCostChangeRequest[]> {
    return this.http
      .get<{ data: SupplierCostChangeRequest[] }>(`${this.baseUrl}/supplier-cost-approvals`)
      .pipe(map((response) => response.data.map(normalizeCostChange)));
  }

  requestSupplierCostChange(
    id: string,
    request: { proposedUnitCost: number; reason: string },
  ): Observable<SupplierCostChangeRequest> {
    return this.http
      .post<SupplierCostChangeRequest | { data: SupplierCostChangeRequest }>(
        `${this.baseUrl}/supplier-cost-approvals/raw-materials/${id}`,
        request,
      )
      .pipe(map((response) => normalizeCostChange(unwrapResponse(response))));
  }

  reviewSupplierCostChange(
    id: string,
    request: { decision: 'approved' | 'rejected'; reviewNote?: string },
  ): Observable<SupplierCostChangeRequest> {
    return this.http
      .patch<SupplierCostChangeRequest | { data: SupplierCostChangeRequest }>(
        `${this.baseUrl}/supplier-cost-approvals/${id}`,
        request,
      )
      .pipe(map((response) => normalizeCostChange(unwrapResponse(response))));
  }
}

function unwrapResponse<T>(response: T | { data: T }): T {
  return typeof response === 'object' && response !== null && 'data' in response
    ? response.data
    : response;
}

function normalizeCostChange(request: SupplierCostChangeRequest): SupplierCostChangeRequest {
  return {
    ...request,
    currentUnitCost: Number(request.currentUnitCost),
    proposedUnitCost: Number(request.proposedUnitCost),
    changePercent: Number(request.changePercent),
  };
}
