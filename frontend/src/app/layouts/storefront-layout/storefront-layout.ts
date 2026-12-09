import { afterNextRender, Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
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
  private readonly hydrated = signal(false);
  private lastUserId: string | null | undefined;

  protected readonly year = new Date().getFullYear();
  protected readonly user = computed(() => (this.hydrated() ? this.auth.user() : null));
  protected readonly cartCount = computed(() => (this.hydrated() ? this.cart.itemCount() : 0));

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
}
