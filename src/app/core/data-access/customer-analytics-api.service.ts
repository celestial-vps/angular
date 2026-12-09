import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { CustomerRfmAnalytics } from '../../shared/models/customer-analytics.models';

@Injectable({ providedIn: 'root' })
export class CustomerAnalyticsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/customers/analytics/rfm';

  getRfm(asOf: string, page: number, limit: number): Observable<CustomerRfmAnalytics> {
    return this.http.get<CustomerRfmAnalytics>(this.baseUrl, {
      params: new HttpParams().set('asOf', asOf).set('page', page).set('limit', limit),
    });
  }
}
