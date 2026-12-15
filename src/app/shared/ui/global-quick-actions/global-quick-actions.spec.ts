import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { NotificationCenterApiService } from '../../../core/data-access/notification-center-api.service';
import { GlobalQuickActions } from './global-quick-actions';

describe('GlobalQuickActions', () => {
  it('navigates to notifications and keeps WhatsApp help available', async () => {
    const navigate = vi.fn().mockResolvedValue(true);
    await TestBed.configureTestingModule({
      imports: [GlobalQuickActions],
      providers: [
        { provide: Router, useValue: { navigate } },
        { provide: AuthService, useValue: { user: () => null } },
        { provide: NotificationCenterApiService, useValue: { list: () => of({ data: [], unreadCount: 0, pagination: { page: 1, limit: 1, total: 0 } }) } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(GlobalQuickActions);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    element.querySelector<HTMLButtonElement>('[aria-label="Buka notifikasi"]')?.click();
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/notifications']);

    element.querySelector<HTMLButtonElement>('[aria-label="WhatsApp bantuan, nomor belum dikonfigurasi"]')?.click();
    fixture.detectChanges();
    expect(element.textContent).toContain('Nomor WhatsApp belum dikonfigurasi');
  });
});
