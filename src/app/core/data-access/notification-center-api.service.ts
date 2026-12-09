import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { NotificationPage, UserNotification } from '../../shared/models/notification.models';

type ApiEnvelope<T> = T | { message: string; data: T };
const unwrap = <T>(response: ApiEnvelope<T>): T =>
  typeof response === 'object' && response !== null && 'message' in response && 'data' in response
    ? response.data
    : response as T;

@Injectable({ providedIn: 'root' })
export class NotificationCenterApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/notification-center';

  list(page = 1, limit = 20): Observable<NotificationPage> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http.get<ApiEnvelope<NotificationPage>>(this.baseUrl, { params }).pipe(map(unwrap));
  }

  markRead(id: string): Observable<UserNotification> {
    return this.http
      .post<ApiEnvelope<UserNotification>>(`${this.baseUrl}/${encodeURIComponent(id)}/read`, {})
      .pipe(map(unwrap));
  }

  markAllRead(): Observable<{ updated: number }> {
    return this.http
      .post<ApiEnvelope<{ updated: number }>>(`${this.baseUrl}/read-all`, {})
      .pipe(map(unwrap));
  }
}
