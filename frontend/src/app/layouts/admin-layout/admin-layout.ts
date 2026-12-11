import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';

interface AdminNavItem {
  label: string;
  path: string;
  icon: string;
  exact?: boolean;
}

interface AdminNavGroup {
  label: string;
  items: AdminNavItem[];
}

@Component({
  selector: 'app-admin-layout',
  imports: [NgTemplateOutlet, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.css',
})
export class AdminLayout {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly user = this.auth.user;
  protected readonly menuOpen = signal(false);
  protected readonly navGroups: AdminNavGroup[] = [
    {
      label: 'Overview',
      items: [{ label: 'Dashboard', path: '/admin', icon: 'space_dashboard', exact: true }],
    },
    {
      label: 'Storefront',
      items: [
        { label: 'Homepage', path: '/admin/homepage', icon: 'web' },
        { label: 'Categories', path: '/admin/categories', icon: 'category' },
        { label: 'Featured products', path: '/admin/products', icon: 'star' },
      ],
    },
    {
      label: 'Marketplace',
      items: [
        { label: 'Sellers', path: '/admin/sellers', icon: 'storefront' },
        { label: 'Product reports', path: '/admin/reports', icon: 'flag' },
      ],
    },
  ];

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.menuOpen.set(false));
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
