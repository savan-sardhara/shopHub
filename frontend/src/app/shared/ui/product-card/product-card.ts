import { Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ProductSummary } from '../../../core/models/catalog.models';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { WishlistService } from '../../../core/wishlist/wishlist.service';
import { CartService } from '../../../modules/cart/cart.service';
import { PricePipe } from '../price.pipe';

@Component({
  selector: 'app-product-card',
  imports: [RouterLink, PricePipe],
  templateUrl: './product-card.html',
  styleUrl: './product-card.css',
})
export class ProductCard {
  private readonly cart = inject(CartService);
  protected readonly wishlist = inject(WishlistService);

  readonly product = input.required<ProductSummary>();

  protected readonly adding = signal(false);
  protected readonly added = signal(false);
  protected readonly addError = signal('');

  protected addToBag(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const item = this.product();
    if (!item.inStock || this.adding()) {
      return;
    }

    this.adding.set(true);
    this.added.set(false);
    this.addError.set('');
    this.cart
      .addItem({ productId: item.id, quantity: 1 })
      .pipe(finalize(() => this.adding.set(false)))
      .subscribe({
        next: () => {
          this.added.set(true);
          setTimeout(() => this.added.set(false), 1600);
        },
        error: (error: unknown) => {
          this.addError.set(apiErrorMessage(error, 'Could not add this piece.'));
          setTimeout(() => this.addError.set(''), 2400);
        },
      });
  }

  protected toggleWishlist(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.wishlist.toggle(this.product());
  }
}
