import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { SupportTicketPage } from './support-ticket-page';

describe('SupportTicketPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SupportTicketPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { user: signal({ id: 'customer-1', role: 'customer' }) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads customer tickets and opens the conversation history', () => {
    const fixture: ComponentFixture<SupportTicketPage> = TestBed.createComponent(SupportTicketPage);
    fixture.detectChanges();
    http.expectOne('/api/v1/support/knowledge/articles?page=1&limit=100&search=&status=all').flush({
      data: [],
      pagination: { page: 1, limit: 100, total: 0 },
    });
    http.expectOne('/api/v1/chat/tickets?page=1&limit=100&status=all').flush({
      data: [{
        id: 'ticket-1',
        requesterId: 'customer-1',
        subject: 'Order status',
        status: 'open',
        createdAt: '2026-12-08T00:00:00.000Z',
        updatedAt: '2026-12-08T00:00:00.000Z',
        latestMessage: 'Please help.',
      }],
      pagination: { page: 1, limit: 100, total: 1 },
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Order status');
    const ticketButton = fixture.nativeElement.querySelector('.support-ticket') as HTMLButtonElement;
    ticketButton.click();
    http.expectOne('/api/v1/chat/tickets/ticket-1/messages').flush({
      data: [{
        id: 'message-1',
        ticketId: 'ticket-1',
        authorId: 'customer-1',
        authorName: 'Customer',
        message: 'Please help.',
        createdAt: '2026-12-08T00:00:00.000Z',
      }],
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Please help.');
    expect(fixture.nativeElement.querySelector('#supportSubject')).not.toBeNull();
  });
});
