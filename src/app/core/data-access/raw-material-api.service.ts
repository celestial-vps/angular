import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { PageResponse } from '../../shared/models/pos.models';
import { RawMaterial } from '../../features/admin/domain/models/raw-material.models';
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
}
