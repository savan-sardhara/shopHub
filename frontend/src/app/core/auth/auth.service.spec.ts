import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { AuthService, homeRouteForRole } from './auth.service';
import { AuthUser } from '../models/identity.models';

const user: AuthUser = {
  id: 'user-1',
  email: 'customer@shophub.local',
  fullName: 'Asha Verma',
  phone: '+919800000005',
  role: 'customer',
  status: 'active',
  emailVerifiedAt: null,
  lastLoginAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  sellerProfile: null,
};

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('logs in with credentials and stores the session', async () => {
    const promise = firstValueFrom(
      service.login({ email: 'customer@shophub.local', password: 'Password123!' }),
    );

    const request = http.expectOne('http://localhost:3000/api/v1/auth/login');
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ success: true, data: { user, accessToken: 'access-token' } });

    await expect(promise).resolves.toEqual({ user, accessToken: 'access-token' });
    expect(service.user()).toEqual(user);
    expect(service.accessToken()).toBe('access-token');
    expect(service.isAuthenticated()).toBe(true);
  });

  it('shares a single refresh request between callers', async () => {
    const first = firstValueFrom(service.refreshSession());
    const second = firstValueFrom(service.refreshSession());

    const request = http.expectOne('http://localhost:3000/api/v1/auth/refresh');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ success: true, data: { user, accessToken: 'refreshed-token' } });

    await Promise.all([first, second]);
    http.expectNone('http://localhost:3000/api/v1/auth/refresh');
    expect(service.accessToken()).toBe('refreshed-token');
  });

  it('skips the refresh request when there is no prior session hint', async () => {
    await expect(firstValueFrom(service.restoreSession())).resolves.toBe(false);
    http.expectNone('http://localhost:3000/api/v1/auth/refresh');
  });

  it('clears the session when refresh fails', async () => {
    service.setSession({ user, accessToken: 'old-token' });
    const promise = firstValueFrom(service.restoreSession());

    const request = http.expectOne('http://localhost:3000/api/v1/auth/refresh');
    request.flush(
      { success: false, error: { message: 'Invalid refresh token' } },
      { status: 401, statusText: 'Unauthorized' },
    );

    await expect(promise).resolves.toBe(false);
    expect(service.user()).toBeNull();
    expect(service.accessToken()).toBeNull();
  });

  it('clears the session after logout', async () => {
    service.setSession({ user, accessToken: 'access-token' });
    const promise = firstValueFrom(service.logout());

    const request = http.expectOne('http://localhost:3000/api/v1/auth/logout');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ success: true, data: { loggedOut: true } });

    await promise;
    expect(service.isAuthenticated()).toBe(false);
  });

  it('routes each role to the right home', () => {
    expect(homeRouteForRole('admin')).toBe('/admin');
    expect(homeRouteForRole('seller')).toBe('/seller');
    expect(homeRouteForRole('customer')).toBe('/account');
    expect(homeRouteForRole(null)).toBe('/account');
  });
});
