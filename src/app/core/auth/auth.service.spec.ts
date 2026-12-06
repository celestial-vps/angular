import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { withInterceptors } from '@angular/common/http';
import { AuthService } from './auth.service';
import { authInterceptor } from '../http/auth.interceptor';
import { SessionResponse } from '../../shared/models/pos.models';

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  const session: SessionResponse = {
    user: { id: 7, name: 'Kasir Toko', email: 'kasir@example.test', role: 'cashier', active: true },
    tokens: {
      accessToken: 'access-one',
      refreshToken: 'session-one.refresh-one',
      tokenType: 'Bearer',
      expiresIn: 900,
    },
  };

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('stores the returned user and token pair after login', () => {
    service.login('kasir@example.test', 'a-long-password').subscribe();
    http.expectOne('/api/v1/auth/login').flush(session);

    expect(service.user()?.id).toBe(7);
    expect(service.accessToken()).toBe('access-one');
    expect(sessionStorage.getItem('retail-pos.session')).toContain('refresh-one');
  });

  it('adapts the backend response envelope and kasir role for the frontend session', () => {
    service.login('kasir@example.test', 'a-long-password').subscribe();
    http.expectOne('/api/v1/auth/login').flush({
      message: 'Success',
      data: {
        user: {
          id: '550e8400-e29b-41d4-a716-446655440000',
          name: 'Kasir Toko',
          email: 'kasir@example.test',
          role: 'kasir',
          active: true,
        },
        accessToken: 'backend-access',
        refreshToken: 'backend-refresh',
      },
    });

    expect(service.user()?.role).toBe('cashier');
    expect(service.accessToken()).toBe('backend-access');
    expect(service.refreshToken()).toBe('backend-refresh');
  });

  it('returns an MFA challenge without creating a local authenticated session', () => {
    let result: unknown;
    service.login('kasir@example.test', 'a-long-password').subscribe((response) => { result = response; });
    http.expectOne('/api/v1/auth/login').flush({
      message: 'Success',
      data: { mfaRequired: true, challengeToken: 'signed-challenge-token' },
    });

    expect(result).toEqual({ mfaRequired: true, challengeToken: 'signed-challenge-token' });
    expect(service.user()).toBeNull();
    expect(sessionStorage.getItem('retail-pos.session')).toBeNull();
  });

  it('stores the session only after a successful MFA challenge', () => {
    service.completeMfaLogin('signed-challenge-token', '123456').subscribe();
    const request = http.expectOne('/api/v1/auth/login/mfa');
    expect(request.request.body).toEqual({ challengeToken: 'signed-challenge-token', code: '123456' });
    request.flush({
      message: 'Success',
      data: {
        user: { id: '550e8400-e29b-41d4-a716-446655440000', name: 'Kasir', email: 'kasir@example.test', role: 'kasir', active: true },
        accessToken: 'mfa-access',
        refreshToken: 'mfa-refresh',
      },
    });

    expect(service.accessToken()).toBe('mfa-access');
    expect(service.user()?.role).toBe('cashier');
  });

  it('keeps admin as the administrator role returned by the backend', () => {
    service.login('admin@example.test', 'a-long-password').subscribe();
    http.expectOne('/api/v1/auth/login').flush({
      message: 'Success',
      data: {
        user: {
          id: '550e8400-e29b-41d4-a716-446655440001',
          name: 'Admin Toko',
          email: 'admin@example.test',
          role: 'admin',
          active: true,
        },
        accessToken: 'admin-access',
        refreshToken: 'admin-refresh',
      },
    });

    expect(service.user()?.role).toBe('admin');
  });

  it('sends the access token on logout before clearing the local session', () => {
    service.login('kasir@example.test', 'a-long-password').subscribe();
    http.expectOne('/api/v1/auth/login').flush(session);

    service.logout().subscribe();
    const request = http.expectOne('/api/v1/auth/logout');
    expect(request.request.headers.get('Authorization')).toBe('Bearer access-one');
    expect(service.user()).toBeNull();
    request.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('shares one refresh request between concurrent callers', () => {
    service.login('kasir@example.test', 'a-long-password').subscribe();
    http.expectOne('/api/v1/auth/login').flush(session);
    const renewed: SessionResponse = {
      ...session,
      tokens: {
        ...session.tokens,
        accessToken: 'access-two',
        refreshToken: 'session-one.refresh-two',
      },
    };

    service.refresh().subscribe();
    service.refresh().subscribe();
    const request = http.expectOne('/api/v1/auth/refresh');
    expect(request.request.body).toEqual({ refreshToken: 'session-one.refresh-one' });
    request.flush(renewed);

    expect(service.accessToken()).toBe('access-two');
    expect(service.refreshToken()).toBe('session-one.refresh-two');
  });
});
