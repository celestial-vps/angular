import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { PageResponse } from '../../shared/models/pos.models';
import { Equipment } from '../../features/admin/domain/models/equipment.models';
import { EquipmentRepository } from '../../features/admin/domain/equipment-repository';
import { ResourceListQuery } from '../../features/admin/domain/resource-list-query';
import { ApiEquipment, normalizeEquipment } from './erp-api-normalizers';
import { normalizeListQuery } from './resource-list-query';

type EquipmentRequest = Omit<Equipment, 'id'>;

@Injectable({ providedIn: 'root' })
export class EquipmentApiService implements EquipmentRepository {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1';

  getEquipment(query: ResourceListQuery = {}): Observable<PageResponse<Equipment>> {
    return this.http
      .post<PageResponse<ApiEquipment>>(`${this.baseUrl}/equipment/q`, normalizeListQuery(query))
      .pipe(map((page) => ({ ...page, data: page.data.map(normalizeEquipment) })));
  }

  createEquipment(request: EquipmentRequest): Observable<Equipment> {
    return this.http
      .post<ApiEquipment>(`${this.baseUrl}/equipment`, request)
      .pipe(map(normalizeEquipment));
  }

  updateEquipment(id: string, request: Partial<EquipmentRequest>): Observable<Equipment> {
    return this.http
      .patch<ApiEquipment>(`${this.baseUrl}/equipment/${id}`, request)
      .pipe(map(normalizeEquipment));
  }

  deactivateEquipment(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/equipment/${id}`);
  }
}
