import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { Product } from '../../shared/models/pos.models';

interface Envelope<T> { data: T; }
export interface ProductImageSearchResult { queryTerms: string[]; labels: Array<{ text: string; score: number }>; products: Product[]; }

@Injectable({ providedIn: 'root' })
export class ProductImageSearchApiService {
  private readonly http = inject(HttpClient);
  search(image: File): Observable<ProductImageSearchResult> {
    const body = new FormData(); body.append('image', image);
    return this.http.post<Envelope<ProductImageSearchResult>>('/api/v1/products/search-by-image', body).pipe(map((result) => result.data));
  }
}
