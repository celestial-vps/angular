import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { UnitConversion, UnitOfMeasure } from '../../shared/models/unit.models';

@Injectable({ providedIn: 'root' })
export class UnitApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/units';

  list(): Observable<UnitOfMeasure[]> {
    return this.http.get<UnitOfMeasure[]>(this.baseUrl);
  }
  create(input: { code: string; name: string; dimension: string }): Observable<UnitOfMeasure> {
    return this.http.post<UnitOfMeasure>(this.baseUrl, input);
  }
  update(id: string, input: { code: string; name: string; dimension: string; active: boolean }): Observable<UnitOfMeasure> {
    return this.http.patch<UnitOfMeasure>(`${this.baseUrl}/${encodeURIComponent(id)}`, input);
  }
  deactivate(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${encodeURIComponent(id)}`);
  }
  listConversions(): Observable<UnitConversion[]> {
    return this.http.get<UnitConversion[]>(`${this.baseUrl}/conversions`);
  }
  createConversion(input: { fromUnitId: string; toUnitId: string; factor: number }): Observable<UnitConversion> {
    return this.http.post<UnitConversion>(`${this.baseUrl}/conversions`, input);
  }
  deleteConversion(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/conversions/${encodeURIComponent(id)}`);
  }
}
