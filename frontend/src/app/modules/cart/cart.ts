import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { CartItem } from '../../core/models/cart.models';
import { apiErrorMessage } from '../../core/utils/api-error';
import { PricePipe } from '../../shared/ui/price.pipe';
import { CartService } from './cart.service';

@Component({
  selector: 'app-cart',
  imports: [RouterLink, PricePipe],
  templateUrl: './cart.html',
})
export class CartPage {
  private readonly cartService = inject(CartService);
  private readonly auth = inject(AuthService);

  protected readonly cart = this.cartService.cart;
  protected readonly loading = this.cartService.loading;
  protected readonly error = this.cartService.error;
  protected readonly isEmpty = this.cartService.isEmpty;
  protected readonly user = this.auth.user;
  protected readonly busyItemId = signal<string | null>(null);
  protected readonly actionError = signal('');
  protected readonly hasUnavailable = computed(() => this.cart()?.hasUnavailable ?? false);

  constructor() {
    inject(Title).setTitle('Your bag · ShopHub');
    this.cartService.ensureLoaded();
  }

  protected changeQuantity(item: CartItem, nextQuantity: number): void {
    if (nextQuantity < 1 || nextQuantity > item.maxQuantity || nextQuantity === item.quantity) {
      return;
    }
    this.runItemAction(item.id, this.cartService.updateItem(item.id, nextQuantity));
  }

  protected removeItem(item: CartItem): void {
    this.runItemAction(item.id, this.cartService.removeItem(item.id));
  }

  protected refresh(): void {
    this.cartService.refresh();
  }

  private runItemAction(itemId: string, request: ReturnType<CartService['removeItem']>): void {
    this.actionError.set('');
    this.busyItemId.set(itemId);
    request.pipe(finalize(() => this.busyItemId.set(null))).subscribe({
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 404) {
          this.actionError.set('Your bag changed — we refreshed it. Please review the items.');
          this.cartService.refresh();
          return;
        }
        this.actionError.set(apiErrorMessage(error, 'We could not update your bag.'));
      },
    });
  }
}
