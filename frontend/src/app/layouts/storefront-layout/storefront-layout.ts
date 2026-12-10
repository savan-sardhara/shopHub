import { afterNextRender, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { WishlistService } from '../../core/wishlist/wishlist.service';
import { CartService } from '../../modules/cart/cart.service';

@Component({
  selector: 'app-storefront-layout',
  imports: [RouterOutlet, RouterLink],
  templateUrl: './storefront-layout.html',
  styleUrl: './storefront-layout.css',
})
export class StorefrontLayout {
  private readonly auth = inject(AuthService);
  private readonly cart = inject(CartService);
  private readonly router = inject(Router);
  private readonly hydrated = signal(false);
  private lastUserId: string | null | undefined;

  protected readonly wishlist = inject(WishlistService);
  protected readonly year = new Date().getFullYear();
  protected readonly user = computed(() => (this.hydrated() ? this.auth.user() : null));
  protected readonly cartCount = computed(() => (this.hydrated() ? this.cart.itemCount() : 0));
  protected readonly wishlistCount = computed(() =>
    this.hydrated() ? this.wishlist.count() : 0,
  );

  protected readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly activeSection = computed(() => {
    const [path, queryString = ''] = this.currentUrl().split('?');
    if (path === '/') {
      return 'home';
    }
    if (path.startsWith('/search')) {
      return 'search';
    }
    if (path.startsWith('/shop')) {
      const params = new URLSearchParams(queryString);
      if (params.get('sort') === 'newest') {
        return 'new';
      }
      if (params.get('featured') === 'true') {
        return 'featured';
      }
      return 'explore';
    }
    if (path.startsWith('/cart') || path.startsWith('/checkout')) {
      return 'bag';
    }
    if (path.startsWith('/wishlist')) {
      return 'saved';
    }
    if (path.startsWith('/account') || path.startsWith('/orders')) {
      return 'account';
    }
    return '';
  });

  constructor() {
    afterNextRender(() => {
      this.lastUserId = this.auth.user()?.id ?? null;
      this.hydrated.set(true);
      this.cart.ensureLoaded();
    });

    effect(() => {
      const userId = this.auth.user()?.id ?? null;
      if (!this.hydrated()) {
        return;
      }
      if (this.lastUserId === undefined) {
        this.lastUserId = userId;
        return;
      }
      if (userId !== this.lastUserId) {
        this.lastUserId = userId;
        this.cart.refresh();
      }
    });
  }

  protected search(event: Event): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const input = form.elements.namedItem('q') as HTMLInputElement | null;
    const q = input?.value.trim() ?? '';
    void this.router.navigate(['/search'], { queryParams: q ? { q } : {} });
  }
}
