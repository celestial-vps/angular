import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';
import { AppNavigation } from '../../navigation/app-navigation';
import { UiAlert } from '../alert/ui-alert';
import { UiBadge } from '../badge/ui-badge';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppNavigation, UiAlert, UiBadge],
  selector: 'app-admin-shell',
  template: `
    <main class="admin-page">
      <app-navigation (logout)="logout.emit()" />
      <header class="admin-topbar">
        <div class="admin-breadcrumb">
          Workspace <span>/</span> <strong>{{ title }}</strong>
        </div>
        <div class="admin-topbar-actions">
          <span class="admin-user">{{ auth.user()?.name }} <span>· {{ roleLabel }}</span></span>
        </div>
      </header>

      <div class="admin-content">
        <div class="admin-heading">
          <div>
            <span class="eyebrow">{{ eyebrow }}</span>
            <h1>{{ title }}</h1>
            <p>{{ description }}</p>
          </div>
          <app-badge class="admin-role-chip"><span class="online-dot"></span> {{ roleLabel }}</app-badge>
        </div>

        @if (errorMessage) {
          <app-alert class="admin-alert admin-alert-error" role="alert">
            <span>!</span>
            <p>{{ errorMessage }}</p>
            <button type="button" aria-label="Tutup pesan" (click)="dismissError.emit()">×</button>
          </app-alert>
        }
        @if (successMessage) {
          <app-alert class="admin-alert admin-alert-success" role="status">
            <span>✓</span>
            <p>{{ successMessage }}</p>
            <button type="button" aria-label="Tutup pesan" (click)="dismissSuccess.emit()">×</button>
          </app-alert>
        }

        <ng-content />
      </div>
    </main>
  `,
})
export class UiAdminShell {
  protected readonly auth = inject(AuthService);

  @Input({ required: true }) title = '';
  @Input({ required: true }) description = '';
  @Input() roleLabel = 'Administrator';
  @Input() eyebrow = 'OPERASIONAL TOKO';
  @Input() errorMessage = '';
  @Input() successMessage = '';
  @Output() readonly logout = new EventEmitter<void>();
  @Output() readonly dismissError = new EventEmitter<void>();
  @Output() readonly dismissSuccess = new EventEmitter<void>();
}
