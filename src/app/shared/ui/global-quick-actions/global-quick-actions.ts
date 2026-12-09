import { ChangeDetectionStrategy, Component, signal } from '@angular/core';

type ActivePanel = 'notifications' | 'whatsapp' | null;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-global-quick-actions',
  template: `
    <div class="quick-actions" (keydown.escape)="closePanel()">
      @if (activePanel() === 'notifications') {
        <section class="quick-panel" id="notification-panel" aria-labelledby="notification-heading">
          <div class="panel-heading">
            <h2 id="notification-heading">Notifikasi</h2>
            <button type="button" class="panel-close" aria-label="Tutup notifikasi" (click)="closePanel()">×</button>
          </div>
          <div class="empty-state">
            <span class="empty-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
              </svg>
            </span>
            <strong>Belum ada notifikasi</strong>
            <p>Peringatan stok, kedaluwarsa, persetujuan, dan shift kasir akan muncul di sini.</p>
          </div>
        </section>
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
        <button
          type="button"
          class="action-button notification-button"
          aria-label="Buka notifikasi"
          [attr.aria-controls]="activePanel() === 'notifications' ? 'notification-panel' : null"
          [attr.aria-expanded]="activePanel() === 'notifications'"
          (click)="togglePanel('notifications')"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
          </svg>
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
      color: #242637;
      background: #fff;
    }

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
export class GlobalQuickActions {
  protected readonly activePanel = signal<ActivePanel>(null);

  protected togglePanel(panel: Exclude<ActivePanel, null>): void {
    this.activePanel.update((current) => current === panel ? null : panel);
  }

  protected closePanel(): void {
    this.activePanel.set(null);
  }
}
