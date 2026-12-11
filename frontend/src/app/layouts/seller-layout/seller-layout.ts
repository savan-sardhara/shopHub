import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import {
  SellerNotificationCounts,
  SellerNotificationKind,
  SellerNotificationsService,
} from '../../modules/seller/seller-notifications.service';

interface SellerNavItem {
  label: string;
  path: string;
  icon: string;
  exact?: boolean;
}

interface SellerNavGroup {
  label: string;
  items: SellerNavItem[];
}

@Component({
  selector: 'app-seller-layout',
  imports: [NgTemplateOutlet, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './seller-layout.html',
  styleUrl: './seller-layout.css',
})
export class SellerLayout {
  private readonly auth = inject(AuthService);
  private readonly notifications = inject(SellerNotificationsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly user = this.auth.user;
  protected readonly menuOpen = signal(false);
  protected readonly notificationCounts = signal<SellerNotificationCounts>({
    newOrders: 0,
    unansweredReviews: 0,
    pendingReturns: 0,
  });
  protected readonly navGroups: SellerNavGroup[] = [
    {
      label: 'Store',
      items: [
        { label: 'Overview', path: '/seller', icon: 'space_dashboard', exact: true },
        { label: 'Messages', path: '/seller/messages', icon: 'forum' },
      ],
    },
    {
      label: 'Catalogue',
      items: [{ label: 'Products', path: '/seller/products', icon: 'inventory_2' }],
    },
    {
      label: 'Operations',
      items: [
        { label: 'Orders', path: '/seller/orders', icon: 'receipt_long' },
        { label: 'Returns', path: '/seller/returns', icon: 'assignment_return' },
        { label: 'Payments', path: '/seller/payments', icon: 'payments' },
        { label: 'Refunds', path: '/seller/refunds', icon: 'currency_exchange' },
        { label: 'Reviews', path: '/seller/reviews', icon: 'reviews' },
        { label: 'Product reports', path: '/seller/reports', icon: 'flag' },
      ],
    },
    {
      label: 'Manage',
      items: [{ label: 'Settings', path: '/seller/settings', icon: 'settings' }],
    },
    {
      label: 'Account',
      items: [
        { label: 'Account', path: '/account', icon: 'person' },
        { label: 'Marketplace', path: '/shop', icon: 'storefront' },
      ],
    },
  ];

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.menuOpen.set(false);
        this.loadNotifications(this.notificationKindFor(this.router.url));
      });

    this.loadNotifications();
  }

  protected badgeFor(path: string): number {
    if (path === '/seller/orders') {
      return this.notificationCounts().newOrders;
    }
    if (path === '/seller/reviews') {
      return this.notificationCounts().unansweredReviews;
    }
    if (path === '/seller/returns') {
      return this.notificationCounts().pendingReturns;
    }
    return 0;
  }

  private notificationKindFor(url: string): SellerNotificationKind | null {
    const path = url.split('?')[0].split('#')[0];
    if (path === '/seller/orders' || path.startsWith('/seller/orders/')) {
      return 'orders';
    }
    if (path === '/seller/reviews') {
      return 'reviews';
    }
    if (path === '/seller/returns') {
      return 'returns';
    }
    return null;
  }

  private loadNotifications(kind: SellerNotificationKind | null = null): void {
    if (!this.auth.isSeller()) {
      return;
    }
    const request = kind ? this.notifications.markSeen(kind) : this.notifications.getCounts();
    request.subscribe({
      next: (counts) => this.notificationCounts.set(counts),
      error: () => undefined,
    });
  }

  protected openMenu(): void {
    this.menuOpen.set(true);
  }

  protected closeMenu(): void {
    this.menuOpen.set(false);
  }

  protected logout(): void {
    this.auth.logout().subscribe(() => void this.router.navigate(['/']));
  }
}
