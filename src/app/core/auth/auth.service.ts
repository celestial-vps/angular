import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, finalize, map, of, shareReplay, tap } from 'rxjs';
import { LoginResult, MfaChallenge, SessionResponse, TokenPair, User } from '../../shared/models/pos.models';

const SESSION_KEY = 'retail-pos.session';

interface BackendAuthResponse {
  user: Omit<User, 'role'> & { role: string };
  accessToken: string;
  refreshToken: string;
  tokenType?: string;
  expiresIn?: number;
}

interface BackendMfaChallenge {
  mfaRequired: true;
  challengeToken: string;
}

type AuthApiResponse =
  | SessionResponse
  | BackendAuthResponse
  | MfaChallenge
  | BackendMfaChallenge
  | { message: string; data: SessionResponse | BackendAuthResponse | MfaChallenge | BackendMfaChallenge };

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private refreshRequest?: Observable<SessionResponse>;
  private permissionsRequest?: Observable<string[]>;
  private readonly tokens = signal<TokenPair | null>(this.readTokens());
  readonly user = signal<User | null>(this.readUser());
  readonly permissions = signal<string[] | null>(null);

  accessToken(): string | null {
    return this.tokens()?.accessToken ?? null;
  }

  refreshToken(): string | null {
    return this.tokens()?.refreshToken ?? null;
  }

  loadPermissions(): Observable<string[]> {
    const cached = this.permissions();
    if (cached !== null) return of(cached);
    if (!this.user()) return of([]);
    if (!this.permissionsRequest) {
      this.permissionsRequest = this.http.get<string[]>('/api/v1/auth/me/permissions').pipe(
        tap((permissions) => this.permissions.set(permissions)),
        finalize(() => { this.permissionsRequest = undefined; }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }
    return this.permissionsRequest;
  }

  login(email: string, password: string): Observable<LoginResult> {
    return this.http
      .post<AuthApiResponse>('/api/v1/auth/login', { email, password })
      .pipe(
        map((response) => this.toLoginResult(response)),
        tap((result) => {
          if ('tokens' in result) this.store(result);
        }),
      );
  }

  completeMfaLogin(challengeToken: string, code: string): Observable<SessionResponse> {
    return this.http
      .post<AuthApiResponse>('/api/v1/auth/login/mfa', { challengeToken, code })
      .pipe(
        map((response) => this.toSession(response)),
        tap((session) => this.store(session)),
      );
  }

  /** Identity providers configured on the backend; empty when SSO is not set up. */
  ssoProviders(): Observable<Array<{ id: string; label: string }>> {
    return this.http.get<Array<{ id: string; label: string }>>('/api/v1/auth/sso/providers');
  }

  /** Returns the provider's authorization URL; the backend keeps the state and nonce. */
  startSso(providerId: string): Observable<string> {
    return this.http
      .get<{ authorizationUrl: string }>(`/api/v1/auth/sso/${encodeURIComponent(providerId)}/start`)
      .pipe(map((response) => response.authorizationUrl));
  }

  /** Trades the one-time code from the SSO callback for a session, or an MFA challenge. */
  completeSsoLogin(code: string): Observable<LoginResult> {
    return this.http
      .post<AuthApiResponse>('/api/v1/auth/sso/exchange', { code })
      .pipe(
        map((response) => this.toLoginResult(response)),
        tap((result) => {
          if ('tokens' in result) this.store(result);
        }),
      );
  }

  registerCustomer(input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    address?: string;
  }): Observable<User> {
    return this.http.post<User>('/api/v1/auth/register/customer', input);
  }

  refresh(): Observable<SessionResponse> {
    if (this.refreshRequest) return this.refreshRequest;
    const refreshToken = this.refreshToken();
    if (!refreshToken) throw new Error('Refresh token is unavailable.');

    this.refreshRequest = this.http
      .post<AuthApiResponse>('/api/v1/auth/refresh', { refreshToken })
      .pipe(
        map((response) => this.toSession(response)),
        tap((session) => this.store(session)),
        finalize(() => (this.refreshRequest = undefined)),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    return this.refreshRequest;
  }

  logout(): Observable<void> {
    const accessToken = this.accessToken();
    const request = this.http.post<void>(
      '/api/v1/auth/logout',
      {},
      {
        headers: accessToken
          ? new HttpHeaders({ Authorization: `Bearer ${accessToken}` })
          : undefined,
      },
    );
    this.clear();
    return request;
  }

  clear(): void {
    this.tokens.set(null);
    this.user.set(null);
    this.permissions.set(null);
    this.permissionsRequest = undefined;
    sessionStorage.removeItem(SESSION_KEY);
  }

  private store(session: SessionResponse): void {
    const currentUser = this.user();
    if (!currentUser || currentUser.id !== session.user.id || currentUser.role !== session.user.role) {
      this.permissions.set(null);
      this.permissionsRequest = undefined;
    }
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    this.tokens.set(session.tokens);
    this.user.set(session.user);
  }

  private toSession(response: AuthApiResponse): SessionResponse {
    const payload = 'data' in response ? response.data : response;
    if ('mfaRequired' in payload) {
      throw new Error('Backend returned an MFA challenge where a session was expected.');
    }
    if ('tokens' in payload) {
      return {
        ...payload,
        user: { ...payload.user, role: this.toUserRole(payload.user.role) },
      };
    }
    if (!payload.accessToken || !payload.refreshToken || !payload.user?.id) {
      throw new Error('Backend returned an incomplete authentication response.');
    }

    const tokens: TokenPair = {
      accessToken: payload.accessToken,
      refreshToken: payload.refreshToken,
      tokenType: payload.tokenType ?? 'Bearer',
      ...(payload.expiresIn === undefined ? {} : { expiresIn: payload.expiresIn }),
    };
    return {
      user: { ...payload.user, role: this.toUserRole(payload.user.role) },
      tokens,
    };
  }

  private toLoginResult(response: AuthApiResponse): LoginResult {
    const payload = 'data' in response ? response.data : response;
    if ('mfaRequired' in payload && payload.mfaRequired === true) {
      if (!payload.challengeToken) throw new Error('Backend returned an incomplete MFA challenge.');
      return { mfaRequired: true, challengeToken: payload.challengeToken };
    }
    return this.toSession(payload);
  }

  private toUserRole(role: string): User['role'] {
    if (role === 'admin') return 'admin';
    if (role === 'cashier' || role === 'kasir') return 'cashier';
    if (role === 'salesman') return 'salesman';
    if (/^[a-z][a-z0-9_-]{1,49}$/.test(role)) return role;
    throw new Error(`Backend returned an invalid user role code: ${role}`);
  }

  private readTokens(): TokenPair | null {
    return this.readSession()?.tokens ?? null;
  }

  private readUser(): User | null {
    return this.readSession()?.user ?? null;
  }

  private readSession(): SessionResponse | null {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const session = JSON.parse(raw) as SessionResponse;
      return session?.tokens?.accessToken && session?.tokens?.refreshToken && session?.user?.id
        ? session
        : null;
    } catch {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
  }
}
