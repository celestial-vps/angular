import { TestBed } from '@angular/core/testing';
import { GlobalQuickActions } from './global-quick-actions';

describe('GlobalQuickActions', () => {
  it('shows empty notification and unconfigured WhatsApp states', async () => {
    await TestBed.configureTestingModule({
      imports: [GlobalQuickActions],
    }).compileComponents();

    const fixture = TestBed.createComponent(GlobalQuickActions);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    element.querySelector<HTMLButtonElement>('[aria-label="Buka notifikasi"]')?.click();
    fixture.detectChanges();
    expect(element.textContent).toContain('Belum ada notifikasi');
    expect(element.textContent).toContain('persetujuan');

    element.querySelector<HTMLButtonElement>('[aria-label="WhatsApp bantuan, nomor belum dikonfigurasi"]')?.click();
    fixture.detectChanges();
    expect(element.textContent).toContain('Nomor WhatsApp belum dikonfigurasi');
    expect(element.querySelector('#notification-panel')).toBeNull();
  });
});
