import { Observable } from 'rxjs';
import { PageResponse } from '../../../shared/models/pos.models';
import { RawMaterial, SupplierCostChangeRequest } from './models/raw-material.models';
import { ResourceListQuery } from './resource-list-query';

export interface RawMaterialRepository {
  getRawMaterials(query?: ResourceListQuery): Observable<PageResponse<RawMaterial>>;
  createRawMaterial(request: Omit<RawMaterial, 'id'>): Observable<RawMaterial>;
  updateRawMaterial(id: string, request: Partial<Omit<RawMaterial, 'id'>>): Observable<RawMaterial>;
  deactivateRawMaterial(id: string): Observable<void>;
  getSupplierCostChanges(): Observable<SupplierCostChangeRequest[]>;
  requestSupplierCostChange(id: string, request: { proposedUnitCost: number; reason: string }): Observable<SupplierCostChangeRequest>;
  reviewSupplierCostChange(id: string, request: { decision: 'approved' | 'rejected'; reviewNote?: string }): Observable<SupplierCostChangeRequest>;
}
