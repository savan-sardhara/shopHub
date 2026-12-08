import { Component, computed, effect, inject, linkedSignal, resource } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { PricePipe } from '../../shared/ui/price.pipe';
import { ProductCard } from '../../shared/ui/product-card/product-card';
import { CatalogService } from './catalog.service';

@Component({
  selector: 'app-product-detail',
  imports: [RouterLink, PricePipe, ProductCard],
  templateUrl: './product-detail.html',
  styleUrl: './product-detail.css',
})
export class ProductDetailPage {
  private readonly catalog = inject(CatalogService);
  private readonly route = inject(ActivatedRoute);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  private readonly slug = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('slug') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('slug') ?? '' },
  );

  protected readonly detail = resource({
    params: () => this.slug(),
    loader: ({ params: slug }) => firstValueFrom(this.catalog.getProduct(slug)),
  });

  protected readonly product = computed(() =>
    this.detail.hasValue() ? this.detail.value().product : undefined,
  );
  protected readonly related = computed(() =>
    this.detail.hasValue() ? this.detail.value().related : [],
  );
  protected readonly isLoading = computed(() => this.detail.status() === 'loading');
  protected readonly hasError = computed(() => this.detail.status() === 'error');

  protected readonly selectedImageIndex = linkedSignal({
    source: () => this.product()?.id,
    computation: () => 0,
  });

  protected readonly selectedImage = computed(() => {
    const images = this.product()?.images ?? [];
    return images[this.selectedImageIndex()] ?? images[0] ?? null;
  });

  protected readonly stockLabel = computed(() => {
    const item = this.product();
    if (!item) {
      return '';
    }
    if (!item.inStock) {
      return 'Out of stock';
    }
    if (item.stockQuantity <= 3) {
      return `Only ${item.stockQuantity} left`;
    }
    return 'In stock';
  });

  constructor() {
    effect(() => {
      const item = this.product();
      if (!item) {
        if (this.detail.hasValue()) {
          return;
        }
        if (this.detail.status() === 'error') {
          this.title.setTitle('Piece unavailable · ShopHub');
          this.meta.updateTag({
            name: 'description',
            content: 'This piece could not be found in the ShopHub collection.',
          });
        }
        return;
      }
      this.title.setTitle(`${item.title} · ${item.brand} · ShopHub`);
      this.meta.updateTag({
        name: 'description',
        content: item.description.slice(0, 160),
      });
    });
  }

  protected selectImage(index: number): void {
    this.selectedImageIndex.set(index);
  }
}
