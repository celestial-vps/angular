import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ProductUnitConversion } from '../../shared/models/product.models';

type ApiEnvelope<T> = T | { message: string; data: T };
const unwrap = <T>(response: ApiEnvelope<T>): T =>
  typeof response === 'object' && response !== null && 'message' in response && 'data' in response
    ? response.data
    : response as T;

@Injectable({ providedIn: 'root' })
export class ProductUnitConversionApiService {
  private readonly http = inject(HttpClient);

  list(productId: string): Observable<ProductUnitConversion[]> {
    return this.http.get<ApiEnvelope<ProductUnitConversion[]>>(
      `/api/v1/products/${encodeURIComponent(productId)}/unit-conversions`,
    ).pipe(map(unwrap));
  }

  create(productId: string, input: { unitName: string; baseQuantity: number }): Observable<ProductUnitConversion> {
    return this.http.post<ApiEnvelope<ProductUnitConversion>>(
      `/api/v1/products/${encodeURIComponent(productId)}/unit-conversions`, input,
    ).pipe(map(unwrap));
  }

  deactivate(productId: string, conversionId: string): Observable<void> {
    return this.http.delete<void>(
      `/api/v1/products/${encodeURIComponent(productId)}/unit-conversions/${encodeURIComponent(conversionId)}`,
    );
  }
}
