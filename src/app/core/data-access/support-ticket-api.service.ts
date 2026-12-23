import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { SupportTicket, SupportTicketAgent, SupportTicketEvent, SupportTicketMessage, SupportTicketRequester, SupportTicketStatus } from '../../shared/models/support-ticket.models';

interface ApiResponse<T> {
  data: T;
}

interface SupportTicketPage {
  data: SupportTicket[];
  pagination: { page: number; limit: number; total: number };
}
export interface SupportTicketFilters { page?: number; limit?: number; status?: string; search?: string; requesterId?: string; assignedTo?: string; from?: string; to?: string; }
export interface ChatContact { contactId: string; contactName: string; contactPhone: string | null; contactRole: 'customer' | 'salesman'; ticketId: string | null; subject: string | null; status: SupportTicketStatus | null; ticketUpdatedAt: string | null; latestMessage: string | null; latestMessageAt: string | null; unreadCount: number; }

@Injectable({ providedIn: 'root' })
export class SupportTicketApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/chat/tickets';

  list(filters: SupportTicketFilters = {}): Observable<SupportTicketPage> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries({ page: 1, limit: 20, status: 'all', ...filters })) {
      if (value !== undefined && value !== '') params = params.set(key, String(value));
    }
    return this.http.get<SupportTicketPage>(this.baseUrl, { params });
  }

  agents(): Observable<SupportTicketAgent[]> { return this.http.get<ApiResponse<SupportTicketAgent[]>>(`${this.baseUrl}/agents`).pipe(map(response => response.data)); }
  requesters(): Observable<SupportTicketRequester[]> { return this.http.get<ApiResponse<SupportTicketRequester[]>>(`${this.baseUrl}/requesters`).pipe(map(response => response.data)); }
  contacts(search = ''): Observable<ChatContact[]> { return this.http.get<ApiResponse<ChatContact[]>>(`${this.baseUrl}/contacts`, { params: { search } }).pipe(map(response => response.data)); }
  startConversation(contactId: string): Observable<SupportTicket> { return this.http.post<ApiResponse<SupportTicket>>(`${this.baseUrl}/contact-conversations`, { contactId }).pipe(map(response => response.data)); }
  events(ticketId: string): Observable<SupportTicketEvent[]> { return this.http.get<ApiResponse<SupportTicketEvent[]>>(`${this.baseUrl}/${ticketId}/events`).pipe(map(response => response.data)); }
  assign(ticketId: string, assignedTo: string | null): Observable<SupportTicket> { return this.http.patch<ApiResponse<SupportTicket>>(`${this.baseUrl}/${ticketId}/assignment`, { assignedTo }).pipe(map(response => response.data)); }
  /** When another participant last read the ticket (null if never). */
  readState(ticketId: string): Observable<{ readAt: string | null }> { return this.http.get<ApiResponse<{ readAt: string | null }>>(`${this.baseUrl}/${ticketId}/read-state`).pipe(map(response => response.data)); }
  markRead(ticketId: string): Observable<unknown> { return this.http.post<ApiResponse<unknown>>(`${this.baseUrl}/${ticketId}/read`, {}).pipe(map(response => response.data)); }

  sendAttachment(ticketId: string, file: File, message = ''): Observable<SupportTicketMessage> {
    const body = new FormData(); body.append('file', file); body.append('message', message);
    return this.http.post<ApiResponse<SupportTicketMessage>>(`${this.baseUrl}/${ticketId}/attachments`, body).pipe(map(response => response.data));
  }

  fetchAttachment(ticketId: string, attachmentUrl: string): Observable<Blob> {
    const filename = attachmentUrl.split('/').at(-1) ?? '';
    return this.http.get(`${this.baseUrl}/${ticketId}/attachments/${encodeURIComponent(filename)}`, { responseType: 'blob' });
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
