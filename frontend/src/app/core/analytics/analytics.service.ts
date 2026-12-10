import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, inject, Injectable, PLATFORM_ID } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { environment } from '../../../environments/environment';

const VISITOR_KEY = 'shophub_analytics_visitor';
const SESSION_KEY = 'shophub_analytics_session';
const SESSION_TTL_MS = 30 * 60 * 1000;
const MAX_BATCH = 20;

interface StoredSession {
  id: string;
  expiresAt: number;
}

export const normalizeAnalyticsPath = (url: string): string | null => {
  const path = url.split('?')[0].split('#')[0];
  if (!path || path.startsWith('/admin') || path.startsWith('/seller')) {
    return null;
  }
  if (/^\/product\/[^/]+$/.test(path)) {
    return '/product/:slug';
  }
  if (/^\/orders\/[^/]+$/.test(path)) {
    return '/orders/:id';
  }
  if (/^\/store\/[^/]+$/.test(path)) {
    return '/store/:slug';
  }
  return path;
};

const createId = (): string => {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const value = Math.floor(Math.random() * 16);
    return (character === 'x' ? value : (value & 0x3) | 0x8).toString(16);
  });
};

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private started = false;
  private lastPath: string | null = null;

  start(): void {
    if (this.started || !isPlatformBrowser(this.platformId)) {
      return;
    }
    this.started = true;
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => this.track(event.urlAfterRedirects));
  }

  private track(url: string): void {
    const path = normalizeAnalyticsPath(url);
    if (!path || path === this.lastPath) {
      return;
    }
    this.lastPath = path;

    const visitorId = this.visitorId();
    const sessionId = this.sessionId();
    if (!visitorId || !sessionId) {
      return;
    }

    const referrer = this.referrer();
    const event = {
      visitorId,
      sessionId,
      path,
      ...(referrer ? { referrer } : {}),
    };

    void fetch(`${environment.apiUrl}/analytics/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ events: [event].slice(0, MAX_BATCH) }),
      keepalive: true,
    }).catch(() => undefined);
  }

  private visitorId(): string | null {
    try {
      const existing = localStorage.getItem(VISITOR_KEY);
      if (existing) {
        return existing;
      }
      const id = createId();
      localStorage.setItem(VISITOR_KEY, id);
      return id;
    } catch {
      return null;
    }
  }

  private sessionId(): string | null {
    try {
      const now = Date.now();
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (raw) {
        const session = JSON.parse(raw) as StoredSession;
        if (session.id && session.expiresAt > now) {
          sessionStorage.setItem(
            SESSION_KEY,
            JSON.stringify({ ...session, expiresAt: now + SESSION_TTL_MS }),
          );
          return session.id;
        }
      }
      const session = { id: createId(), expiresAt: now + SESSION_TTL_MS };
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      return session.id;
    } catch {
      return null;
    }
  }

  private referrer(): string | undefined {
    try {
      if (!document.referrer) {
        return undefined;
      }
      const referrer = new URL(document.referrer);
      return referrer.hostname === location.hostname ? undefined : referrer.hostname.slice(0, 300);
    } catch {
      return undefined;
    }
  }
}
