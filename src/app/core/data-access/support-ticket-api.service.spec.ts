import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SupportTicketApiService } from './support-ticket-api.service';

describe('SupportTicketApiService', () => {
  let api: SupportTicketApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(SupportTicketApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates a ticket and unwraps the API response envelope', () => {
    let response: unknown;
    api.create('Order status', 'Please help me track my order.').subscribe((value) => (response = value));
    const request = http.expectOne({ method: 'POST', url: '/api/v1/chat/tickets' });
    expect(request.request.body).toEqual({
      subject: 'Order status',
      message: 'Please help me track my order.',
    });
    request.flush({
      data: {
        id: 'ticket-1',
        requesterId: 'customer-1',
        subject: 'Order status',
        status: 'open',
        createdAt: '2026-12-08T00:00:00.000Z',
        updatedAt: '2026-12-08T00:00:00.000Z',
        messages: [],
      },
    });
    expect(response).toEqual({
      id: 'ticket-1',
      requesterId: 'customer-1',
      subject: 'Order status',
      status: 'open',
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
      messages: [],
    });
  });

  it('associates a published help article with a new ticket when selected', () => {
    api.create('Order status', 'Please help me track my order.', 'article-1').subscribe();
    const request = http.expectOne({ method: 'POST', url: '/api/v1/chat/tickets' });
    expect(request.request.body).toEqual({
      subject: 'Order status',
      message: 'Please help me track my order.',
      articleId: 'article-1',
    });
    request.flush({ data: {} });
  });

  it('sends replies to a ticket-specific endpoint', () => {
    let response: unknown;
    api.sendMessage('ticket-1', 'Thanks').subscribe((value) => (response = value));
    const request = http.expectOne({
      method: 'POST',
      url: '/api/v1/chat/tickets/ticket-1/messages',
    });
    expect(request.request.body).toEqual({ message: 'Thanks' });
    request.flush({
      data: {
        id: 'message-1',
        ticketId: 'ticket-1',
        authorId: 'customer-1',
        message: 'Thanks',
        createdAt: '2026-12-08T00:00:00.000Z',
      },
    });
    expect(response).toEqual({
      id: 'message-1',
      ticketId: 'ticket-1',
      authorId: 'customer-1',
      message: 'Thanks',
      createdAt: '2026-12-08T00:00:00.000Z',
    });
  });
});
