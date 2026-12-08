import { Component, computed, inject, resource } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Category, ProductListResult } from '../../core/models/catalog.models';
import { ProductCard } from '../../shared/ui/product-card/product-card';
import { CatalogService } from '../catalog/catalog.service';
import { HomeService } from './home.service';

@Component({
  selector: 'app-home',
  imports: [RouterLink, ProductCard],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  private readonly homeService = inject(HomeService);
  private readonly catalog = inject(CatalogService);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  protected readonly hero = this.homeService.hero;

  protected readonly categories = resource({
    loader: () => firstValueFrom(this.catalog.getCategories()),
    defaultValue: [] as Category[],
  });

  protected readonly featured = resource({
    loader: () =>
      firstValueFrom(this.catalog.listProducts({ featured: true, limit: 8, sort: 'featured' })),
    defaultValue: {
      items: [],
      meta: { page: 1, limit: 8, total: 0, totalPages: 0 },
    } as ProductListResult,
  });

  protected readonly featuredProducts = computed(() => this.featured.value().items);
  protected readonly objectCount = computed(() =>
    this.categories.value().reduce((total, category) => total + category.productCount, 0),
  );
  protected readonly isLoading = computed(
    () => this.categories.status() === 'loading' || this.featured.status() === 'loading',
  );
  protected readonly hasError = computed(
    () => this.categories.status() === 'error' || this.featured.status() === 'error',
  );

  constructor() {
    this.title.setTitle('ShopHub — Objects for considered living');
    this.meta.updateTag({
      name: 'description',
      content:
        'Shop furniture, ceramics, textiles and small-batch objects from independent makers across India.',
    });
  }
}
