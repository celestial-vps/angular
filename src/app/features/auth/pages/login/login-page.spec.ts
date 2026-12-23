import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { SessionResponse, User } from '../../../../shared/models/pos.models';
import { LoginPage } from './login-page';

describe('LoginPage navigation', () => {
  const user = signal<User | null>(null);
  const navigateByUrl = vi.fn();
  const login = vi.fn();
  const completeMfaLogin = vi.fn();
  const ssoProviders = vi.fn();
  const startSso = vi.fn();
  const completeSsoLogin = vi.fn();
  let sessionReason: string | null;
  let routeData: Record<string, unknown>;
  let callbackParams: Record<string, string | null>;

  const sessionFor = (role: User['role']): SessionResponse => ({
    user: {
      id: '550e8400-e29b-41d4-a716-446655440000',
      name: role === 'admin' ? 'Admin Toko' : 'Kasir Toko',
      email: `${role}@example.test`,
      role,
      active: true,
    },
    tokens: {
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      tokenType: 'Bearer',
      expiresIn: 900,
    },
  });

  beforeEach(async () => {
    user.set(null);
    sessionReason = null;
    navigateByUrl.mockReset();
    login.mockReset();
    completeMfaLogin.mockReset();
    ssoProviders.mockReset().mockReturnValue(of([]));
    startSso.mockReset();
    completeSsoLogin.mockReset();
    routeData = {};
    callbackParams = {};
    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        { provide: Router, useValue: { navigateByUrl } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              get data() { return routeData; },
              queryParamMap: {
                get: (name: string) => (name === 'reason' ? sessionReason : callbackParams[name] ?? null),
              },
            },
          },
        },
        { provide: AuthService, useValue: { user, login, completeMfaLogin, ssoProviders, startSso, completeSsoLogin } },
      ],
    }).compileComponents();
  });

  function submitLogin(): ComponentFixture<LoginPage> {
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    fixture.nativeElement
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    return fixture;
  }

  it('routes administrators to management after login', () => {
    login.mockReturnValue(of(sessionFor('admin')));

    submitLogin();

    expect(navigateByUrl).toHaveBeenCalledWith('/admin');
  });

  it('keeps cashiers on the sales page after login', () => {
    login.mockReturnValue(of(sessionFor('cashier')));

    submitLogin();

    expect(navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('routes customer accounts to the online store after login', () => {
    login.mockReturnValue(of(sessionFor('customer')));

    submitLogin();

    expect(navigateByUrl).toHaveBeenCalledWith('/shop');
  });

  it('requests a TOTP code after password login returns an MFA challenge', () => {
    login.mockReturnValue(of({ mfaRequired: true, challengeToken: 'challenge-token' }));

    const fixture = submitLogin();

    expect(fixture.nativeElement.textContent).toContain('Verifikasi dua langkah');
    expect(fixture.nativeElement.querySelector('#mfa-code')).not.toBeNull();
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('finishes login after the authenticator code is accepted', () => {
    login.mockReturnValue(of({ mfaRequired: true, challengeToken: 'challenge-token' }));
    completeMfaLogin.mockReturnValue(of(sessionFor('cashier')));
    const fixture = submitLogin();
    const input = fixture.nativeElement.querySelector('#mfa-code') as HTMLInputElement;
    input.value = '123456';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('form').dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();

    expect(completeMfaLogin).toHaveBeenCalledWith('challenge-token', '123456');
    expect(navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('routes an already authenticated administrator away from login', () => {
    user.set(sessionFor('admin').user);

    TestBed.createComponent(LoginPage);

    expect(navigateByUrl).toHaveBeenCalledWith('/admin');
  });

  it('routes an already authenticated customer to the online store', () => {
    user.set(sessionFor('customer').user);

    TestBed.createComponent(LoginPage);

    expect(navigateByUrl).toHaveBeenCalledWith('/shop');
  });

  it('explains that the session expired when redirected back to login', () => {
    sessionReason = 'session-expired';

    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Sesi Anda telah berakhir. Silakan masuk kembali.',
    );
  });

  it('shows API authentication errors without replacing them with a generic login message', () => {
    login.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 401, error: { message: 'Invalid login' } })),
    );

    const fixture = submitLogin();

    expect(fixture.nativeElement.textContent).toContain('Email atau kata sandi tidak valid.');
  });

  it('displays structured API errors for non-credential failures', () => {
    login.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 503,
            error: { message: 'Authentication service unavailable' },
          }),
      ),
    );

    const fixture = submitLogin();

    expect(fixture.nativeElement.textContent).toContain('Authentication service unavailable');
  });

  describe('single sign-on', () => {
    const ssoButton = (fixture: ComponentFixture<LoginPage>) =>
      Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('app-button'))
        .find((button) => button.textContent?.includes('Masuk dengan'));

    it('hides SSO when no provider is configured', () => {
      const fixture = TestBed.createComponent(LoginPage);
      fixture.detectChanges();
      expect(ssoButton(fixture)).toBeUndefined();
    });

    it('sends the browser to the provider authorization URL', () => {
      ssoProviders.mockReturnValue(of([{ id: 'google', label: 'Google Workspace' }]));
      startSso.mockReturnValue(of('https://accounts.example.test/authorize?state=abc'));
      const fixture = TestBed.createComponent(LoginPage);
      const redirectTo = vi.spyOn(fixture.componentInstance as unknown as { redirectTo: (url: string) => void }, 'redirectTo')
        .mockImplementation(() => undefined);
      fixture.detectChanges();
      const button = ssoButton(fixture);
      expect(button?.textContent).toContain('Google Workspace');
      button!.querySelector('button')!.click();
      expect(startSso).toHaveBeenCalledWith('google');
      expect(redirectTo).toHaveBeenCalledWith('https://accounts.example.test/authorize?state=abc');
    });

    it('exchanges the callback code, removes it from the URL, and signs the user in', () => {
      routeData = { ssoCallback: true };
      callbackParams = { code: 'one-time-code' };
      completeSsoLogin.mockReturnValue(of(sessionFor('admin')));
      TestBed.createComponent(LoginPage).detectChanges();
      expect(navigateByUrl).toHaveBeenNthCalledWith(1, '/login', { replaceUrl: true });
      expect(completeSsoLogin).toHaveBeenCalledWith('one-time-code');
      expect(navigateByUrl).toHaveBeenLastCalledWith('/admin');
    });

    it('continues with the MFA step when the SSO account has MFA enabled', () => {
      routeData = { ssoCallback: true };
      callbackParams = { code: 'one-time-code' };
      completeSsoLogin.mockReturnValue(of({ mfaRequired: true, challengeToken: 'challenge' }));
      const fixture = TestBed.createComponent(LoginPage);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Verifikasi dua langkah');
    });

    it('explains an error code sent back by the backend without calling the exchange', () => {
      routeData = { ssoCallback: true };
      callbackParams = { error: 'SSO_ACCOUNT_NOT_LINKED' };
      const fixture = TestBed.createComponent(LoginPage);
      fixture.detectChanges();
      expect(completeSsoLogin).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('belum terhubung ke akun aktif');
    });

    it('ignores a code query parameter on the normal login route', () => {
      callbackParams = { code: 'one-time-code' };
      TestBed.createComponent(LoginPage).detectChanges();
      expect(completeSsoLogin).not.toHaveBeenCalled();
    });
  });
});
