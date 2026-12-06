import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor session expiry', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let auth: AuthService;
  let router: Router;

  const session = {
    user: {
      id: '550e8400-e29b-41d4-a716-446655440000',
      name: 'Admin Toko',
      email: 'admin@example.test',
      role: 'admin',
      active: true,
    },
    tokens: {
      accessToken: 'expired-access-token',
      refreshToken: 'valid-refresh-token',
      tokenType: 'Bearer',
      expiresIn: 900,
    },
  };

  beforeEach(() => {
    sessionStorage.setItem('retail-pos.session', JSON.stringify(session));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem('retail-pos.session');
  });

  it('clears the session and routes to login when refresh fails', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    client.get('/api/v1/products').subscribe({ error: () => undefined });

    http.expectOne('/api/v1/products').flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectOne('/api/v1/auth/refresh').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(auth.user()).toBeNull();
    expect(sessionStorage.getItem('retail-pos.session')).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { reason: 'session-expired' },
      replaceUrl: true,
    });
  });

  it('preserves the renewed session when the retried request fails with a server error', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    client.get('/api/v1/products').subscribe({ error: () => undefined });

    http.expectOne('/api/v1/products').flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectOne('/api/v1/auth/refresh').flush({
      message: 'Success',
      data: {
        user: session.user,
        tokens: {
          ...session.tokens,
          accessToken: 'renewed-access-token',
          refreshToken: 'renewed-refresh-token',
        },
      },
    });
    const retry = http.expectOne('/api/v1/products');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer renewed-access-token');
    retry.flush({}, { status: 500, statusText: 'Server Error' });

    expect(auth.accessToken()).toBe('renewed-access-token');
    expect(auth.user()).toEqual(session.user);
    expect(navigate).not.toHaveBeenCalled();
  });
});
