import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NotificationCenterPage } from './notification-center-page';

describe('NotificationCenterPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotificationCenterPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the inbox and marks a notification as read', () => {
    const fixture: ComponentFixture<NotificationCenterPage> = TestBed.createComponent(NotificationCenterPage);
    fixture.detectChanges();
    http.expectOne('/api/v1/navigation/me').flush([]);
    http.expectOne('/api/v1/notification-center?page=1&limit=20').flush({
      message: 'Success',
      data: {
        data: [{
          id: 'notice-1',
          category: 'payment',
          title: 'Pembayaran berhasil',
          body: 'Pesanan telah dibayar.',
          data: { saleId: 'sale-1' },
          readAt: null,
          createdAt: '2025-01-01T00:00:00.000Z',
        }],
        unreadCount: 1,
        pagination: { page: 1, limit: 20, total: 1 },
      },
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('1 belum dibaca');
    expect(fixture.nativeElement.textContent).toContain('Pembayaran berhasil');
    fixture.nativeElement.querySelector('article.notification-card button')?.click();
    http.expectOne({
      method: 'POST',
      url: '/api/v1/notification-center/notice-1/read',
    }).flush({
      message: 'Success',
      data: {
        id: 'notice-1',
        category: 'payment',
        title: 'Pembayaran berhasil',
        body: 'Pesanan telah dibayar.',
        data: { saleId: 'sale-1' },
        readAt: '2025-01-02T00:00:00.000Z',
        createdAt: '2025-01-01T00:00:00.000Z',
      },
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('0 belum dibaca');
    expect(fixture.nativeElement.querySelector('article.notification-card button')).toBeNull();
  });
});
