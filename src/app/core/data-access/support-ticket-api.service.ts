import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { SupportTicket, SupportTicketMessage, SupportTicketStatus } from '../../shared/models/support-ticket.models';

interface ApiResponse<T> {
  data: T;
}

interface SupportTicketPage {
  data: SupportTicket[];
  pagination: { page: number; limit: number; total: number };
}

@Injectable({ providedIn: 'root' })
export class SupportTicketApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/chat/tickets';

  list(): Observable<SupportTicketPage> {
    const params = new HttpParams().set('page', 1).set('limit', 100).set('status', 'all');
    return this.http.get<SupportTicketPage>(this.baseUrl, { params });
  }

  create(subject: string, message: string, articleId: string | null = null): Observable<SupportTicket> {
    const body = articleId ? { subject, message, articleId } : { subject, message };
    return this.http.post<ApiResponse<SupportTicket>>(this.baseUrl, body)
      .pipe(map((response) => response.data));
  }

  messages(ticketId: string): Observable<SupportTicketMessage[]> {
    return this.http.get<ApiResponse<SupportTicketMessage[]>>(`${this.baseUrl}/${ticketId}/messages`)
      .pipe(map((response) => response.data));
  }

  sendMessage(ticketId: string, message: string): Observable<SupportTicketMessage> {
    return this.http.post<ApiResponse<SupportTicketMessage>>(
      `${this.baseUrl}/${ticketId}/messages`,
      { message },
    ).pipe(map((response) => response.data));
  }

  updateStatus(ticketId: string, status: SupportTicketStatus): Observable<SupportTicket> {
    return this.http.patch<ApiResponse<SupportTicket>>(
      `${this.baseUrl}/${ticketId}/status`,
      { status },
    ).pipe(map((response) => response.data));
  }
}
