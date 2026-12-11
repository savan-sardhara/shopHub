import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, map, Observable, of, shareReplay, tap, throwError } from 'rxjs';
import { ApiSuccess } from '../models/api.models';
import {
  AuthSessionResponse,
  AuthUser,
  EmailActionResponse,
  LoginPayload,
  PasswordResetPayload,
  RegisterPayload,
  UserRole,
} from '../models/identity.models';
import { environment } from '../../../environments/environment';

const SESSION_HINT_KEY = 'shophub_has_session';

const readSessionHint = (): boolean => {
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
};

const writeSessionHint = (hasSession: boolean): void => {
  try {
    if (hasSession) {
      localStorage.setItem(SESSION_HINT_KEY, '1');
    } else {
      localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Storage can be unavailable in privacy modes; the refresh cookie still remains the source.
  }
};

export const homeRouteForRole = (role: UserRole | null | undefined): string => {
  if (role === 'admin') {
    return '/admin';
  }
  if (role === 'seller') {
    return '/seller';
  }
  return '/account';
};

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;
  private readonly userState = signal<AuthUser | null>(null);
  private readonly tokenState = signal<string | null>(null);
  private refreshInFlight: Observable<AuthSessionResponse> | null = null;

  readonly user = this.userState.asReadonly();
  readonly accessToken = this.tokenState.asReadonly();
  readonly isAuthenticated = computed(() => this.userState() !== null);
  readonly isAdmin = computed(() => this.userState()?.role === 'admin');
  readonly isSeller = computed(() => this.userState()?.role === 'seller');
  readonly homeRoute = computed(() => homeRouteForRole(this.userState()?.role));

  login(payload: LoginPayload): Observable<AuthSessionResponse> {
    return this.http
      .post<ApiSuccess<AuthSessionResponse>>(`${this.baseUrl}/auth/login`, payload, {
        withCredentials: true,
      })
      .pipe(
        map((response) => response.data),
        tap((session) => this.setSession(session)),
      );
  }

  register(payload: RegisterPayload): Observable<AuthSessionResponse> {
    return this.http
      .post<ApiSuccess<AuthSessionResponse>>(`${this.baseUrl}/auth/register`, payload, {
        withCredentials: true,
      })
      .pipe(
        map((response) => response.data),
        tap((session) => this.setSession(session)),
      );
  }

  forgotPassword(email: string): Observable<EmailActionResponse> {
    return this.http
      .post<ApiSuccess<EmailActionResponse>>(`${this.baseUrl}/auth/forgot-password`, { email })
      .pipe(map((response) => response.data));
  }

  resetPassword(payload: PasswordResetPayload): Observable<EmailActionResponse> {
    return this.http
      .post<ApiSuccess<EmailActionResponse>>(`${this.baseUrl}/auth/reset-password`, payload)
      .pipe(map((response) => response.data));
  }

  verifyEmail(token: string): Observable<EmailActionResponse> {
    return this.http
      .post<ApiSuccess<EmailActionResponse>>(`${this.baseUrl}/auth/verify-email`, { token })
      .pipe(map((response) => response.data));
  }

  resendVerification(email: string): Observable<EmailActionResponse> {
    return this.http
      .post<ApiSuccess<EmailActionResponse>>(`${this.baseUrl}/auth/resend-verification`, { email })
      .pipe(map((response) => response.data));
  }

  refreshSession(): Observable<AuthSessionResponse> {
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }

    this.refreshInFlight = this.http
      .post<ApiSuccess<AuthSessionResponse>>(
        `${this.baseUrl}/auth/refresh`,
        {},
        { withCredentials: true },
      )
      .pipe(
        map((response) => response.data),
        tap((session) => this.setSession(session)),
        catchError((error: unknown) => {
          this.clearSession();
          return throwError(() => error);
        }),
        finalize(() => {
          this.refreshInFlight = null;
        }),
        shareReplay({ bufferSize: 1, refCount: true }),
      );

    return this.refreshInFlight;
  }

  restoreSession(): Observable<boolean> {
    if (!readSessionHint()) {
      return of(false);
    }

    return this.refreshSession().pipe(
      map(() => true),
      catchError(() => of(false)),
    );
  }

  logout(): Observable<void> {
    return this.http
      .post<ApiSuccess<{ loggedOut: boolean }>>(
        `${this.baseUrl}/auth/logout`,
        {},
        { withCredentials: true },
      )
      .pipe(
        map(() => undefined),
        catchError(() => of(undefined)),
        finalize(() => this.clearSession()),
      );
  }

  setSession({ user, accessToken }: AuthSessionResponse): void {
    this.userState.set(user);
    this.tokenState.set(accessToken);
    writeSessionHint(true);
  }

  setUser(user: AuthUser): void {
    this.userState.set(user);
    writeSessionHint(true);
  }

  clearSession(): void {
    this.userState.set(null);
    this.tokenState.set(null);
    writeSessionHint(false);
  }
}
