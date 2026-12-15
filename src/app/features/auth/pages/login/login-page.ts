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
    if (user) void this.router.navigateByUrl(this.destinationForRole(user.role));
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
