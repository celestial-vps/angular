import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  CustomerPrivacyDataCategory,
  CustomerPrivacyExport,
  CustomerPrivacyRequest,
  CustomerPrivacyRequestPage,
  CustomerPrivacyRequestType,
  CustomerPrivacyRetentionCandidates,
  CustomerPrivacyRetentionPolicy,
  CustomerMarketingPreferences,
} from '../../shared/models/customer-privacy.models';

interface ApiResponse<T> {
  data: T;
}

@Injectable({ providedIn: 'root' })
export class CustomerPrivacyApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/privacy';

  listMyRequests(): Observable<CustomerPrivacyRequestPage> {
    const params = new HttpParams().set('page', 1).set('limit', 100);
    return this.http.get<ApiResponse<CustomerPrivacyRequestPage>>(`${this.baseUrl}/me/requests`, { params })
      .pipe(map((response) => response.data));
  }

  getMyMarketingPreferences(): Observable<CustomerMarketingPreferences> {
    return this.http.get<ApiResponse<CustomerMarketingPreferences>>('/api/v1/customers/me/marketing-preferences')
      .pipe(map((response) => response.data));
  }

  updateMyMarketingPreferences(preferences: { email: boolean; sms: boolean; whatsapp: boolean }): Observable<CustomerMarketingPreferences> {
    return this.http.put<ApiResponse<CustomerMarketingPreferences>>(
      '/api/v1/customers/me/marketing-preferences', { preferences },
    ).pipe(map((response) => response.data));
  }

  createMyRequest(requestType: CustomerPrivacyRequestType, reason: string): Observable<CustomerPrivacyRequest> {
    return this.http.post<ApiResponse<CustomerPrivacyRequest>>(`${this.baseUrl}/me/requests`, { requestType, reason })
      .pipe(map((response) => response.data));
  }

  exportMyData(requestId: string): Observable<CustomerPrivacyExport> {
    const params = new HttpParams().set('requestId', requestId);
    return this.http.get<ApiResponse<CustomerPrivacyExport>>(`${this.baseUrl}/me/export`, { params })
      .pipe(map((response) => response.data));
  }

  listRequests(): Observable<CustomerPrivacyRequestPage> {
    const params = new HttpParams().set('page', 1).set('limit', 100);
    return this.http.get<ApiResponse<CustomerPrivacyRequestPage>>(`${this.baseUrl}/requests`, { params })
      .pipe(map((response) => response.data));
  }

  reviewRequest(id: string, decision: 'approve' | 'reject', note: string): Observable<CustomerPrivacyRequest> {
    return this.http.patch<ApiResponse<CustomerPrivacyRequest>>(
      `${this.baseUrl}/requests/${id}/review`,
      { decision, note },
    ).pipe(map((response) => response.data));
  }

  completeRequest(id: string): Observable<CustomerPrivacyRequest> {
    return this.http.post<ApiResponse<CustomerPrivacyRequest>>(`${this.baseUrl}/requests/${id}/complete`, {})
      .pipe(map((response) => response.data));
  }

  listRetentionPolicies(): Observable<CustomerPrivacyRetentionPolicy[]> {
    return this.http.get<ApiResponse<CustomerPrivacyRetentionPolicy[]>>(`${this.baseUrl}/retention-policies`)
      .pipe(map((response) => response.data));
  }

  listRetentionCandidates(): Observable<CustomerPrivacyRetentionCandidates> {
    return this.http.get<ApiResponse<CustomerPrivacyRetentionCandidates>>(`${this.baseUrl}/retention-candidates`)
      .pipe(map((response) => response.data));
  }

  redactExpiredSupportTicket(id: string, reason: string): Observable<{ id: string; redacted: boolean }> {
    return this.http.post<ApiResponse<{ id: string; redacted: boolean }>>(
      `${this.baseUrl}/retention-candidates/support/${id}/redact`,
      { reason },
    ).pipe(map((response) => response.data));
  }

  saveRetentionPolicy(policy: {
    dataCategory: CustomerPrivacyDataCategory;
    retentionDays: number;
    legalBasis: string;
    enabled: boolean;
  }): Observable<CustomerPrivacyRetentionPolicy> {
    return this.http.put<ApiResponse<CustomerPrivacyRetentionPolicy>>(
      `${this.baseUrl}/retention-policies/${policy.dataCategory}`,
      {
        retentionDays: policy.retentionDays,
        legalBasis: policy.legalBasis,
        enabled: policy.enabled,
      },
    ).pipe(map((response) => response.data));
  }
}
