import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProductSummary } from '../../../core/models/catalog.models';
import { PricePipe } from '../price.pipe';

@Component({
  selector: 'app-product-card',
  imports: [RouterLink, PricePipe],
  templateUrl: './product-card.html',
  styleUrl: './product-card.css',
})
export class ProductCard {
  readonly product = input.required<ProductSummary>();
}
