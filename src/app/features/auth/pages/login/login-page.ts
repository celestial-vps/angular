import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { UiAlert } from '../../../../shared/ui/alert/ui-alert';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiControl } from '../../../../shared/ui/control/ui-control';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiSpinner } from '../../../../shared/ui/spinner/ui-spinner';
import { SessionResponse } from '../../../../shared/models/pos.models';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

/** Error codes the backend appends to the SSO callback URL. */
export function ssoErrorMessage(code: string | null): string {
  switch (code) {
    case 'SSO_ACCOUNT_NOT_LINKED': return 'Akun SSO ini belum terhubung ke akun aktif. Hubungi administrator toko.';
    case 'ROLE_INACTIVE': return 'Role akun Anda sedang nonaktif. Hubungi administrator toko.';
    case 'SSO_STATE_INVALID':
    case 'SSO_STATE_EXPIRED': return 'Sesi login SSO kedaluwarsa. Silakan mulai login lagi.';
    case 'SSO_AUTHORIZATION_FAILED': return 'Login SSO dibatalkan.';
    default: return 'Login SSO gagal. Silakan coba lagi atau gunakan email dan kata sandi.';
  }
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, UiAlert, UiButton, UiControl, UiFormField, UiSpinner],
  selector: 'app-login-page',
  templateUrl: './login-page.html',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly mfaChallengeToken = signal('');
  protected readonly showPassword = signal(false);
  protected readonly ssoProviders = signal<Array<{ id: string; label: string }>>([]);
  protected readonly ssoStarting = signal('');

  constructor() {
    const reason = this.route.snapshot.queryParamMap.get('reason');
    if (reason === 'session-expired') {
      this.errorMessage.set('Sesi Anda telah berakhir. Silakan masuk kembali.');
    } else if (reason === 'mfa-enabled') {
      this.errorMessage.set('MFA diaktifkan. Masuk kembali dengan kata sandi dan kode authenticator.');
    } else if (reason === 'mfa-disabled') {
      this.errorMessage.set('Pengaturan MFA berubah. Silakan masuk kembali.');
    }
    const user = this.auth.user();
    if (user) {
      void this.router.navigateByUrl(this.destinationForRole(user.role));
      return;
    }
    if (this.route.snapshot.data?.['ssoCallback']) {
      this.finishSso(this.route.snapshot.queryParamMap.get('code'), this.route.snapshot.queryParamMap.get('error'));
    }
    this.auth.ssoProviders().subscribe({
      next: (providers) => this.ssoProviders.set(providers),
      // SSO is optional; without providers the page simply shows password login.
      error: () => this.ssoProviders.set([]),
    });
  }

  protected startSso(providerId: string): void {
    this.errorMessage.set('');
    this.ssoStarting.set(providerId);
    this.auth.startSso(providerId).subscribe({
      next: (authorizationUrl) => this.redirectTo(authorizationUrl),
      error: (error: unknown) => {
        this.ssoStarting.set('');
        this.errorMessage.set(apiErrorMessage(error, 'Login SSO tidak dapat dimulai. Coba lagi atau gunakan email dan kata sandi.'));
      },
    });
  }

  /** Overridable in tests; leaving the app is required to reach the identity provider. */
  protected redirectTo(url: string): void {
    window.location.assign(url);
  }

  private finishSso(code: string | null, error: string | null): void {
    // Drop the one-time code from the address bar and history before using it.
    void this.router.navigateByUrl('/login', { replaceUrl: true });
    if (error || !code) {
      this.errorMessage.set(ssoErrorMessage(error));
      return;
    }
    this.submitting.set(true);
    this.auth.completeSsoLogin(code).subscribe({
      next: (result) => {
        this.submitting.set(false);
        if ('mfaRequired' in result) {
          this.mfaChallengeToken.set(result.challengeToken);
          return;
        }
        this.navigateAfterLogin(result);
      },
      error: (failure: unknown) => {
        this.submitting.set(false);
        const response = failure instanceof HttpErrorResponse ? failure : null;
        this.errorMessage.set(response?.status === 401
          ? 'Sesi login SSO sudah kedaluwarsa atau sudah dipakai. Silakan masuk ulang.'
          : apiErrorMessage(failure, 'Login SSO gagal. Silakan coba kembali.'));
      },
    });
  }

  protected login(email: string, password: string): void {
    this.errorMessage.set('');
    this.submitting.set(true);
    this.auth.login(email, password).subscribe({
      next: (result) => {
        this.submitting.set(false);
        if ('mfaRequired' in result) {
          this.mfaChallengeToken.set(result.challengeToken);
          return;
        }
        this.navigateAfterLogin(result);
      },
      error: (error: unknown) => {
        const response = error instanceof HttpErrorResponse ? error : null;
        const message =
          response?.status === 0
            ? 'Backend tidak dapat dihubungi. Periksa koneksi dan coba lagi.'
            : response?.status === 401
              ? 'Email atau kata sandi tidak valid.'
              : apiErrorMessage(error, 'Login gagal. Silakan coba kembali.');
        this.errorMessage.set(message);
        this.submitting.set(false);
      },
    });
  }

  protected completeMfa(code: string): void {
    const challengeToken = this.mfaChallengeToken();
    if (!challengeToken) return;
    this.errorMessage.set('');
    this.submitting.set(true);
    this.auth.completeMfaLogin(challengeToken, code).subscribe({
      next: (session) => {
        this.submitting.set(false);
        this.mfaChallengeToken.set('');
        this.navigateAfterLogin(session);
      },
      error: (error: unknown) => {
        const response = error instanceof HttpErrorResponse ? error : null;
        this.errorMessage.set(
          response?.status === 401
            ? 'Kode authenticator tidak valid atau sudah digunakan. Masukkan kode terbaru.'
            : apiErrorMessage(error, 'Verifikasi MFA gagal. Silakan coba kembali.'),
        );
        this.submitting.set(false);
      },
    });
  }

  protected cancelMfa(): void {
    this.mfaChallengeToken.set('');
    this.errorMessage.set('');
  }

  private navigateAfterLogin(session: SessionResponse): void {
    void this.router.navigateByUrl(this.destinationForRole(session.user.role));
  }

  private destinationForRole(role: string): string {
    if (role === 'admin') return '/admin';
    if (role === 'customer') return '/shop';
    if (role === 'supplier') return '/supplier/orders';
    return '/';
  }
}
