import { computed, Injectable, signal } from '@angular/core';

export type UserRole = 'customer' | 'seller' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthSession {
  user: AuthUser;
  accessToken: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly userState = signal<AuthUser | null>(null);
  private readonly tokenState = signal<string | null>(null);

  readonly user = this.userState.asReadonly();
  readonly accessToken = this.tokenState.asReadonly();
  readonly isAuthenticated = computed(() => this.userState() !== null);
  readonly isAdmin = computed(() => this.userState()?.role === 'admin');
  readonly isSeller = computed(() => this.userState()?.role === 'seller');

  setSession({ user, accessToken }: AuthSession): void {
    this.userState.set(user);
    this.tokenState.set(accessToken);
  }

  clearSession(): void {
    this.userState.set(null);
    this.tokenState.set(null);
  }
}
