import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { AccountSession, MfaEnrollment, MfaStatus } from '../../shared/models/account-security.models';

interface ApiResponse<T> {
  data: T;
}

@Injectable({ providedIn: 'root' })
export class AccountSecurityApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/auth';

  getMfaStatus(): Observable<MfaStatus> {
    return this.http.get<ApiResponse<MfaStatus>>(`${this.baseUrl}/mfa`).pipe(map((response) => response.data));
  }

  startMfaEnrollment(password: string): Observable<MfaEnrollment> {
    return this.http.post<ApiResponse<MfaEnrollment>>(`${this.baseUrl}/mfa/enrollment`, { password })
      .pipe(map((response) => response.data));
  }

  confirmMfaEnrollment(code: string): Observable<MfaStatus> {
    return this.http.post<ApiResponse<MfaStatus>>(`${this.baseUrl}/mfa/enrollment/confirm`, { code })
      .pipe(map((response) => response.data));
  }

  disableMfa(password: string, code: string): Observable<MfaStatus> {
    return this.http.post<ApiResponse<MfaStatus>>(`${this.baseUrl}/mfa/disable`, { password, code })
      .pipe(map((response) => response.data));
  }

  regenerateRecoveryCodes(password: string, code: string): Observable<MfaStatus> {
    return this.http.post<ApiResponse<MfaStatus>>(`${this.baseUrl}/mfa/recovery-codes`, { password, code })
      .pipe(map((response) => response.data));
  }

  getSessions(): Observable<AccountSession[]> {
    return this.http.get<ApiResponse<AccountSession[]>>(`${this.baseUrl}/sessions`)
      .pipe(map((response) => response.data));
  }

  revokeSession(id: string): Observable<{ revoked: boolean }> {
    return this.http.delete<ApiResponse<{ revoked: boolean }>>(`${this.baseUrl}/sessions/${id}`)
      .pipe(map((response) => response.data));
  }
}
