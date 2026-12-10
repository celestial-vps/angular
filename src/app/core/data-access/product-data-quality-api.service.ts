import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ProductDataQualityReport } from '../../shared/models/product.models';

type ApiEnvelope<T> = T | { message: string; data: T };
const unwrap = <T>(response: ApiEnvelope<T>): T =>
  typeof response === 'object' && response !== null && 'message' in response && 'data' in response
    ? response.data
    : response as T;

@Injectable({ providedIn: 'root' })
export class ProductDataQualityApiService {
  private readonly http = inject(HttpClient);

  list(page = 1, limit = 5): Observable<ProductDataQualityReport> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http.get<ApiEnvelope<ProductDataQualityReport>>('/api/v1/products/data-quality', { params })
      .pipe(map(unwrap));
  }
}
