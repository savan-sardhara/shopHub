import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-account-layout',
  imports: [RouterLink, RouterOutlet],
  templateUrl: './account-layout.html',
})
export class AccountLayout {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly user = this.auth.user;

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly activeSection = computed(() => {
    const [pathAndQuery, fragment = ''] = this.currentUrl().split('#');
    const path = pathAndQuery.split('?')[0];

    if (path === '/account') {
      if (fragment === 'addresses') {
        return 'addresses';
      }
      if (fragment === 'profile') {
        return 'profile';
      }
      return 'overview';
    }
    if (path.startsWith('/orders')) {
      return 'orders';
    }
    if (path.startsWith('/wishlist')) {
      return 'saved';
    }
    return '';
  });
}
