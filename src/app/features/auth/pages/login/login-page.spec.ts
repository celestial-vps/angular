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
  let sessionReason: string | null;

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
    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        { provide: Router, useValue: { navigateByUrl } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: (name: string) => (name === 'reason' ? sessionReason : null),
              },
            },
          },
        },
        { provide: AuthService, useValue: { user, login, completeMfaLogin } },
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
});
