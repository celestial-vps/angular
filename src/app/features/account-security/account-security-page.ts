import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AccountSecurityApiService } from '../../core/data-access/account-security-api.service';
import { AccountSession, MfaEnrollment, MfaStatus } from '../../shared/models/account-security.models';
import { UiAdminShell } from '../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../shared/ui/button/ui-button';
import { apiErrorMessage } from '../../shared/utils/api-error-message';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell, UiButton],
  selector: 'app-account-security-page',
  templateUrl: './account-security-page.html',
  styleUrl: './account-security-page.scss',
})
export class AccountSecurityPage implements OnInit {
  private readonly api = inject(AccountSecurityApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly mfaStatus = signal<MfaStatus | null>(null);
  protected readonly enrollment = signal<MfaEnrollment | null>(null);
  protected readonly sessions = signal<AccountSession[]>([]);
  protected readonly enrollmentPassword = signal('');
  protected readonly enrollmentCode = signal('');
  protected readonly disablePassword = signal('');
  protected readonly disableCode = signal('');
  protected readonly recoveryCodePassword = signal('');
  protected readonly recoveryTotpCode = signal('');
  protected readonly recoveryCodes = signal<string[]>([]);
  protected readonly recoveryCodesRequireReauthentication = signal(false);

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    let completed = 0;
    const done = () => {
      completed += 1;
      if (completed === 2) this.loading.set(false);
    };
    this.api.getMfaStatus().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (status) => { this.mfaStatus.set(status); done(); },
      error: (error: unknown) => this.fail(error, done),
    });
    this.api.getSessions().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (sessions) => { this.sessions.set(sessions); done(); },
      error: (error: unknown) => this.fail(error, done),
    });
  }

  protected startEnrollment(): void {
    const password = this.enrollmentPassword();
    if (!password) {
      this.errorMessage.set('Masukkan kata sandi saat ini untuk memulai pengaturan MFA.');
      return;
    }
    this.saving.set(true);
    this.api.startMfaEnrollment(password).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.enrollment.set(result);
        this.enrollmentCode.set('');
        this.enrollmentPassword.set('');
        this.saving.set(false);
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected confirmEnrollment(): void {
    const code = this.enrollmentCode();
    if (!/^\d{6}$/.test(code)) {
      this.errorMessage.set('Masukkan kode authenticator yang terdiri dari 6 digit.');
      return;
    }
    this.saving.set(true);
    this.api.confirmMfaEnrollment(code).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (status) => {
        this.mfaStatus.set(status);
        this.enrollment.set(null);
        this.enrollmentCode.set('');
        this.recoveryCodes.set(status.recoveryCodes ?? []);
        this.recoveryCodesRequireReauthentication.set(Boolean(status.reauthenticationRequired));
        this.saving.set(false);
        if (status.reauthenticationRequired) {
          this.successMessage.set('Simpan recovery codes sebelum melanjutkan login ulang.');
          return;
        }
        this.successMessage.set('MFA authenticator berhasil diaktifkan.');
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected disableMfa(): void {
    const password = this.disablePassword();
    const code = this.disableCode();
    if (!password || !/^\d{6}$/.test(code)) {
      this.errorMessage.set('Masukkan kata sandi dan kode authenticator 6 digit.');
      return;
    }
    this.saving.set(true);
    this.api.disableMfa(password, code).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (status) => {
        this.mfaStatus.set(status);
        this.disablePassword.set('');
        this.disableCode.set('');
        this.saving.set(false);
        if (status.reauthenticationRequired) {
          this.auth.clear();
          void this.router.navigate(['/login'], { queryParams: { reason: 'mfa-disabled' } });
          return;
        }
        this.successMessage.set('MFA berhasil dinonaktifkan.');
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected regenerateRecoveryCodes(): void {
    const password = this.recoveryCodePassword();
    const code = this.recoveryTotpCode();
    if (!password || !/^\d{6}$/.test(code)) {
      this.errorMessage.set('Masukkan kata sandi dan kode authenticator 6 digit.');
      return;
    }
    this.saving.set(true);
    this.api.regenerateRecoveryCodes(password, code).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.recoveryCodePassword.set('');
        this.recoveryTotpCode.set('');
        this.recoveryCodes.set(result.recoveryCodes ?? []);
        this.recoveryCodesRequireReauthentication.set(false);
        this.mfaStatus.update((status) => status
          ? { ...status, recoveryCodesRemaining: result.recoveryCodesRemaining }
          : status);
        this.saving.set(false);
        this.successMessage.set('Recovery codes baru dibuat. Kode lama tidak berlaku lagi.');
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected acknowledgeRecoveryCodes(): void {
    this.recoveryCodes.set([]);
    if (this.recoveryCodesRequireReauthentication()) {
      this.auth.clear();
      void this.router.navigate(['/login'], { queryParams: { reason: 'mfa-enabled' } });
    }
    this.recoveryCodesRequireReauthentication.set(false);
  }

  protected revokeSession(session: AccountSession): void {
    this.saving.set(true);
    this.api.revokeSession(session.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set('Sesi perangkat berhasil dicabut.');
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }

  private fail(error: unknown, complete?: () => void): void {
    this.errorMessage.set(apiErrorMessage(error, 'Pengaturan keamanan gagal dimuat.'));
    this.saving.set(false);
    complete?.();
  }
}
