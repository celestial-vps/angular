import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

type Envelope<T> = T | { message: string; data: T };
const unwrap = <T>(value: Envelope<T>): T => typeof value === 'object' && value !== null && 'data' in value ? value.data : value as T;

@Injectable({ providedIn: 'root' })
export class InternalWorkflowApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/internal';

  private get<T>(url: string, params?: HttpParams): Observable<T> { return this.http.get<Envelope<T>>(url, { params }).pipe(map(unwrap)); }
  announcements(): Observable<Array<{id:string;title:string;body:string;read:boolean;startsAt:string}>> { return this.get(`${this.base}/announcements`); }
  acknowledgeAnnouncement(id:string): Observable<{read:boolean}> { return this.http.post<Envelope<{read:boolean}>>(`${this.base}/announcements/${id}/read`,{}).pipe(map(unwrap)); }
  cases(status='open'): Observable<Array<Record<string,unknown>>> { return this.get(`${this.base}/service-cases`,new HttpParams().set('status',status)); }
  createCase(input:Record<string,unknown>): Observable<{id:string;status:string}> { return this.http.post<Envelope<{id:string;status:string}>>(`${this.base}/service-cases`,input).pipe(map(unwrap)); }
  updateCase(id:string,input:Record<string,unknown>): Observable<Record<string,unknown>> { return this.http.patch<Envelope<Record<string,unknown>>>(`${this.base}/service-cases/${id}`,input).pipe(map(unwrap)); }
  priceRequests(status='pending'): Observable<Array<Record<string,unknown>>> { return this.get(`${this.base}/price-requests`,new HttpParams().set('status',status)); }
  decidePrice(id:string,decision:'approved'|'rejected',note=''): Observable<Record<string,unknown>> { return this.http.post<Envelope<Record<string,unknown>>>(`${this.base}/price-requests/${id}/decision`,{decision,note}).pipe(map(unwrap)); }
  createAnnouncement(input:Record<string,unknown>): Observable<Record<string,unknown>> { return this.http.post<Envelope<Record<string,unknown>>>(`${this.base}/announcements`,input).pipe(map(unwrap)); }
}
