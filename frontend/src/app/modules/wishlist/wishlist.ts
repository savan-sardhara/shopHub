import { Component, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { WishlistService } from '../../core/wishlist/wishlist.service';
import { ProductCard } from '../../shared/ui/product-card/product-card';

@Component({
  selector: 'app-wishlist',
  imports: [RouterLink, ProductCard],
  templateUrl: './wishlist.html',
})
export class WishlistPage {
  protected readonly wishlist = inject(WishlistService);

  constructor() {
    inject(Title).setTitle('Saved pieces · ShopHub');
  }
}
