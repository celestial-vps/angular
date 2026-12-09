import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  PosLayaway,
  PosRental,
  PosServiceTicket,
  PosServiceTicketStep,
  PosServiceTicketReport,
  PosServiceInstructionTemplate,
  PosSpecialOrder,
  SpecialOrderStatus,
  ServiceTicketStatus,
} from '../../shared/models/pos-service-orders.models';

interface ApiResponse<T> {
  data: T;
}

@Injectable({ providedIn: 'root' })
export class PosServiceOrdersApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/pos/service-orders';

  listTickets(): Observable<PosServiceTicket[]> {
    return this.http.get<ApiResponse<PosServiceTicket[]>>(`${this.baseUrl}/tickets`).pipe(map((response) => response.data));
  }

  getTicketReport(view: 'all' | 'open' | 'overdue'): Observable<PosServiceTicketReport> {
    const params = new HttpParams().set('view', view);
    return this.http.get<ApiResponse<PosServiceTicketReport>>(`${this.baseUrl}/tickets/report`, { params })
      .pipe(map((response) => response.data));
  }

  listInstructionTemplates(): Observable<PosServiceInstructionTemplate[]> {
    return this.http.get<ApiResponse<PosServiceInstructionTemplate[]>>(`${this.baseUrl}/instruction-templates`)
      .pipe(map((response) => response.data));
  }

  createInstructionTemplate(input: {
    code: string;
    name: string;
    description: string | null;
    steps: { componentName: string; workDescription: string; dueOffsetHours: number | null }[];
  }): Observable<PosServiceInstructionTemplate> {
    return this.http.post<ApiResponse<PosServiceInstructionTemplate>>(`${this.baseUrl}/instruction-templates`, input)
      .pipe(map((response) => response.data));
  }

  updateInstructionTemplate(id: string, input: Partial<{
    code: string;
    name: string;
    description: string | null;
    active: boolean;
    steps: { componentName: string; workDescription: string; dueOffsetHours: number | null }[];
  }>): Observable<PosServiceInstructionTemplate> {
    return this.http.patch<ApiResponse<PosServiceInstructionTemplate>>(`${this.baseUrl}/instruction-templates/${id}`, input)
      .pipe(map((response) => response.data));
  }

  createTicket(input: Record<string, unknown>): Observable<PosServiceTicket> {
    return this.http.post<ApiResponse<PosServiceTicket>>(`${this.baseUrl}/tickets`, input).pipe(map((response) => response.data));
  }

  updateTicket(id: string, input: Partial<{
    status: ServiceTicketStatus;
    scheduledDueAt: string | null;
    delayReason: string | null;
    estimatedCost: number;
    actualCost: number;
  }>): Observable<PosServiceTicket> {
    return this.http.patch<ApiResponse<PosServiceTicket>>(`${this.baseUrl}/tickets/${id}`, input).pipe(map((response) => response.data));
  }

  decideTicketConfiguration(id: string, decision: 'approved' | 'rejected', note: string): Observable<PosServiceTicket> {
    return this.http.post<ApiResponse<PosServiceTicket>>(`${this.baseUrl}/tickets/${id}/configuration-decision`, { decision, note })
      .pipe(map((response) => response.data));
  }

  listTicketSteps(id: string): Observable<PosServiceTicketStep[]> {
    return this.http.get<ApiResponse<PosServiceTicketStep[]>>(`${this.baseUrl}/tickets/${id}/steps`).pipe(map((response) => response.data));
  }

  addTicketStep(id: string, input: { componentName: string; workDescription: string; scheduledDueAt: string | null }): Observable<PosServiceTicketStep> {
    return this.http.post<ApiResponse<PosServiceTicketStep>>(`${this.baseUrl}/tickets/${id}/steps`, input)
      .pipe(map((response) => response.data));
  }

  updateTicketStep(id: string, input: Partial<PosServiceTicketStep>): Observable<PosServiceTicketStep> {
    return this.http.patch<ApiResponse<PosServiceTicketStep>>(`${this.baseUrl}/ticket-steps/${id}`, input)
      .pipe(map((response) => response.data));
  }

  listRentals(): Observable<PosRental[]> {
    return this.http.get<ApiResponse<PosRental[]>>(`${this.baseUrl}/rentals`).pipe(map((response) => response.data));
  }

  createRental(input: Record<string, unknown>): Observable<PosRental> {
    return this.http.post<ApiResponse<PosRental>>(`${this.baseUrl}/rentals`, input).pipe(map((response) => response.data));
  }

  returnRental(id: string, input: { returnStatus: 'returned' | 'damaged' | 'lost'; conditionAfter: Record<string, unknown>; returnNote: string }): Observable<PosRental> {
    return this.http.post<ApiResponse<PosRental>>(`${this.baseUrl}/rentals/${id}/return`, input).pipe(map((response) => response.data));
  }

  listLayaways(): Observable<PosLayaway[]> {
    return this.http.get<ApiResponse<PosLayaway[]>>(`${this.baseUrl}/layaways`).pipe(map((response) => response.data));
  }

  createLayaway(input: Record<string, unknown>): Observable<PosLayaway> {
    return this.http.post<ApiResponse<PosLayaway>>(`${this.baseUrl}/layaways`, input).pipe(map((response) => response.data));
  }

  recordLayawayPayment(id: string, input: { amount: number; paymentMethod: string; reference: string }): Observable<PosLayaway> {
    return this.http.post<ApiResponse<PosLayaway>>(`${this.baseUrl}/layaways/${id}/payments`, input)
      .pipe(map((response) => response.data));
  }

  updateLayawayStatus(id: string, status: 'collected' | 'cancelled'): Observable<PosLayaway> {
    return this.http.patch<ApiResponse<PosLayaway>>(`${this.baseUrl}/layaways/${id}/status`, { status })
      .pipe(map((response) => response.data));
  }

  listSpecialOrders(): Observable<PosSpecialOrder[]> {
    return this.http.get<ApiResponse<PosSpecialOrder[]>>(`${this.baseUrl}/special-orders`).pipe(map((response) => response.data));
  }

  createSpecialOrder(input: Record<string, unknown>): Observable<PosSpecialOrder> {
    return this.http.post<ApiResponse<PosSpecialOrder>>(`${this.baseUrl}/special-orders`, input)
      .pipe(map((response) => response.data));
  }

  updateSpecialOrder(id: string, input: Partial<{ status: SpecialOrderStatus; quotedPrice: number | null; expectedAt: string | null; notes: string | null }>): Observable<PosSpecialOrder> {
    return this.http.patch<ApiResponse<PosSpecialOrder>>(`${this.baseUrl}/special-orders/${id}`, input)
      .pipe(map((response) => response.data));
  }
}
