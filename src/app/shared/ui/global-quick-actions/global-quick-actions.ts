import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, interval, of, startWith, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { NotificationCenterApiService } from '../../../core/data-access/notification-center-api.service';
import { SupportTicketSocketService } from '../../../core/data-access/support-ticket-socket.service';
import { UserNotification } from '../../models/notification.models';
import { CommandPaletteService } from '../command-palette/command-palette.service';

type ActivePanel = 'whatsapp' | null;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-global-quick-actions',
  template: `
    <div class="quick-actions" (keydown.escape)="closePanel()">
      @if (latestNotification(); as notification) {
        <button type="button" class="notification-toast" (click)="openNotifications()">
          <strong>{{ notification.title }}</strong><span>{{ notification.body }}</span>
        </button>
      }
      @if (activePanel() === 'whatsapp') {
        <section class="quick-panel" id="whatsapp-panel" aria-labelledby="whatsapp-heading">
          <div class="panel-heading">
            <h2 id="whatsapp-heading">WhatsApp</h2>
            <button type="button" class="panel-close" aria-label="Tutup WhatsApp" (click)="closePanel()">×</button>
          </div>
          <p class="panel-message">Nomor WhatsApp belum dikonfigurasi. Tombol kontak akan aktif setelah data dan pengaturannya tersedia.</p>
        </section>
      }

      <div class="action-buttons">
        @if (auth.user()?.role !== 'customer') {
          <button
            type="button"
            class="action-button search-button"
            aria-label="Cari menu cepat"
            aria-keyshortcuts="Control+K Meta+K"
            title="Cari menu cepat (Ctrl+K)"
            (click)="palette.open()"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
          </button>
        }
        <button
          type="button"
          class="action-button notification-button"
          [attr.aria-label]="unreadCount() ? 'Buka notifikasi, ' + unreadCount() + ' belum dibaca' : 'Buka notifikasi'"
          title="Buka pusat notifikasi"
          (click)="openNotifications()"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
          </svg>
          @if (unreadCount() > 0) {
            <span class="notification-badge" aria-live="polite">{{ unreadCount() > 99 ? '99+' : unreadCount() }}</span>
          }
        </button>
        <button
          type="button"
          class="action-button whatsapp-button"
          aria-label="WhatsApp bantuan, nomor belum dikonfigurasi"
          [attr.aria-controls]="activePanel() === 'whatsapp' ? 'whatsapp-panel' : null"
          [attr.aria-expanded]="activePanel() === 'whatsapp'"
          (click)="togglePanel('whatsapp')"
        >
          <span aria-hidden="true">WA</span>
        </button>
      </div>
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      right: calc(1.25rem + env(safe-area-inset-right, 0px));
      bottom: calc(1.25rem + env(safe-area-inset-bottom, 0px));
      z-index: 1200;
      display: block;
      font-family: var(--font-display, 'Segoe UI', Arial, sans-serif);
    }

    .quick-actions {
      display: grid;
      justify-items: end;
      gap: 0.75rem;
    }

    .notification-toast {
      display: grid; gap: .25rem; width: min(22rem, calc(100vw - 2rem)); padding: .85rem 1rem;
      border: 1px solid #c7d2fe; border-radius: .85rem; background: #fff; color: #242637;
      box-shadow: 0 8px 28px #17203329; text-align: left; cursor: pointer;
    }
    .notification-toast span { color: #64748b; font-size: .82rem; }

    .action-buttons {
      display: grid;
      justify-items: end;
      gap: 0.65rem;
    }

    .action-button {
      display: grid;
      width: 3.25rem;
      height: 3.25rem;
      place-items: center;
      border: 0;
      border-radius: 50%;
      box-shadow: 0 5px 18px #17203333;
      cursor: pointer;
    }

    .action-button:focus-visible,
    .panel-close:focus-visible {
      outline: 3px solid #6658d3;
      outline-offset: 3px;
    }

    .notification-button {
      position: relative;
      color: #242637;
      background: #fff;
    }

    .notification-badge {
      position: absolute;
      top: -0.2rem;
      right: -0.2rem;
      display: grid;
      min-width: 1.15rem;
      height: 1.15rem;
      place-items: center;
      padding: 0 0.2rem;
      border: 2px solid #fff;
      border-radius: 999px;
      background: #dc2626;
      color: #fff;
      font: 700 0.65rem/1 'Segoe UI', Arial, sans-serif;
    }

    .search-button {
      color: #242637;
      background: #fff;
    }
    .search-button svg,
    .notification-button svg {
      width: 1.35rem;
      height: 1.35rem;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 1.8;
    }

    .whatsapp-button {
      color: #fff;
      background: #128c55;
      font-size: 0.9rem;
      font-weight: 800;
      letter-spacing: -0.04em;
    }

    .quick-panel {
      width: min(22rem, calc(100vw - 2rem));
      padding: 1rem;
      border: 1px solid #e2e8f0;
      border-radius: 1rem;
      background: #fff;
      box-shadow: 0 12px 36px #17203329;
      color: #242637;
    }

    .panel-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .panel-heading h2 {
      margin: 0;
      font-size: 1rem;
    }

    .panel-close {
      display: grid;
      width: 2rem;
      height: 2rem;
      place-items: center;
      border: 0;
      border-radius: 50%;
      background: #f1f3f8;
      color: #475569;
      font-size: 1.25rem;
    }

    .empty-state {
      display: grid;
      justify-items: center;
      gap: 0.45rem;
      padding: 1.5rem 0.5rem 0.75rem;
      text-align: center;
    }

    .empty-icon {
      display: grid;
      width: 2.5rem;
      height: 2.5rem;
      place-items: center;
      border-radius: 50%;
      background: #f0efff;
      color: #5547c2;
      font-size: 1.25rem;
    }

    .empty-icon svg {
      width: 1.25rem;
      height: 1.25rem;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 1.8;
    }

    .empty-state strong {
      font-size: 0.95rem;
    }

    .empty-state p,
    .panel-message {
      margin: 0;
      color: #64748b;
      font-size: 0.85rem;
      line-height: 1.5;
    }

    .panel-message {
      padding-top: 0.75rem;
    }
  `,
})
export class GlobalQuickActions implements OnInit {
  protected readonly activePanel = signal<ActivePanel>(null);
  protected readonly unreadCount = signal(0);
  protected readonly latestNotification = signal<UserNotification | null>(null);
  protected readonly palette = inject(CommandPaletteService);
  protected readonly auth = inject(AuthService);
  private readonly api = inject(NotificationCenterApiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly socket = inject(SupportTicketSocketService);

  ngOnInit(): void {
    this.socket.notifications$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((notification) => {
      this.unreadCount.update((count) => count + 1);
      this.latestNotification.set(notification);
      window.setTimeout(() => {
        if (this.latestNotification()?.id === notification.id) this.latestNotification.set(null);
      }, 7000);
    });
    interval(30000).pipe(
      startWith(0),
      switchMap(() => this.auth.user()
        ? this.api.list(1, 1).pipe(catchError(() => of(null)))
        : of(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((page) => this.unreadCount.set(page?.unreadCount ?? 0));
  }

  protected openNotifications(): void {
    this.closePanel();
    void this.router.navigate(['/notifications']);
  }

  protected togglePanel(panel: Exclude<ActivePanel, null>): void {
    this.activePanel.update((current) => current === panel ? null : panel);
  }

  protected closePanel(): void {
    this.activePanel.set(null);
  }
}
