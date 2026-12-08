import { Component, computed, inject, resource } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  Category,
  ProductListFilters,
  ProductListResult,
  ProductSort,
} from '../../core/models/catalog.models';
import { ProductCard } from '../../shared/ui/product-card/product-card';
import { CatalogService } from './catalog.service';

const sorts: ProductSort[] = ['featured', 'newest', 'price_asc', 'price_desc', 'name'];

const toSort = (value: string | null): ProductSort =>
  sorts.includes(value as ProductSort) ? (value as ProductSort) : 'featured';

const toPage = (value: string | null): number => {
  const parsed = Number.parseInt(value ?? '1', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
};

const toRupees = (value: string | null): number | undefined => {
  if (!value) {
    return undefined;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
};

@Component({
  selector: 'app-catalog',
  imports: [ProductCard],
  templateUrl: './catalog.html',
  styleUrl: './catalog.css',
})
export class Catalog {
  private readonly catalog = inject(CatalogService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly metaService = inject(Meta);

  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  protected readonly filters = computed<ProductListFilters>(() => {
    const params = this.queryParams();
    const featuredParam = params.get('featured');

    return {
      category: params.get('category') || undefined,
      q: params.get('q') || undefined,
      minPrice: toRupees(params.get('min_price')),
      maxPrice: toRupees(params.get('max_price')),
      sort: toSort(params.get('sort')),
      featured: featuredParam === 'true' ? true : featuredParam === 'false' ? false : undefined,
      page: toPage(params.get('page')),
      limit: 24,
    };
  });

  protected readonly categories = resource({
    loader: () => firstValueFrom(this.catalog.getCategories()),
    defaultValue: [] as Category[],
  });

  protected readonly products = resource({
    params: () => this.filters(),
    loader: ({ params }) => firstValueFrom(this.catalog.listProducts(params)),
    defaultValue: {
      items: [],
      meta: { page: 1, limit: 24, total: 0, totalPages: 0 },
    } as ProductListResult,
  });

  protected readonly items = computed(() => this.products.value().items);
  protected readonly meta = computed(() => this.products.value().meta);
  protected readonly isLoading = computed(() => this.products.status() === 'loading');
  protected readonly hasError = computed(() => this.products.status() === 'error');

  protected readonly activeCategory = computed(() => {
    const slug = this.filters().category;
    return this.categories.value().find((category) => category.slug === slug) ?? null;
  });

  protected readonly priceLabel = computed(() => {
    const min = this.filters().minPrice;
    const max = this.filters().maxPrice;
    const format = (value: number) => `₹${value.toLocaleString('en-IN')}`;

    if (min !== undefined && max !== undefined) {
      return `${format(min)}–${format(max)}`;
    }
    if (min !== undefined) {
      return `From ${format(min)}`;
    }
    if (max !== undefined) {
      return `Under ${format(max)}`;
    }
    return '';
  });

  constructor() {
    this.title.setTitle('Explore the collection · ShopHub');
    this.metaService.updateTag({
      name: 'description',
      content:
        'Browse furniture, ceramics, textiles, lighting and pantry staples from independent makers across India.',
    });
  }

  protected setCategory(slug: string): void {
    const next = this.filters().category === slug ? null : slug;
    this.updateQuery({ category: next, page: null });
  }

  protected setSort(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as ProductSort;
    this.updateQuery({ sort: value === 'featured' ? null : value, page: null });
  }

  protected toggleFeatured(): void {
    this.updateQuery({
      featured: this.filters().featured === true ? null : 'true',
      page: null,
    });
  }

  protected search(event: Event): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const input = form.elements.namedItem('q') as HTMLInputElement | null;
    const q = input?.value.trim() ?? '';
    this.updateQuery({ q: q || null, page: null });
  }

  protected clearCategory(): void {
    this.updateQuery({ category: null, page: null });
  }

  protected clearSearch(): void {
    this.updateQuery({ q: null, page: null });
  }

  protected applyPrice(event: Event): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const minInput = form.elements.namedItem('min_price') as HTMLInputElement | null;
    const maxInput = form.elements.namedItem('max_price') as HTMLInputElement | null;

    let min = toRupees(minInput?.value ?? null);
    let max = toRupees(maxInput?.value ?? null);
    if (min !== undefined && max !== undefined && min > max) {
      [min, max] = [max, min];
    }

    this.updateQuery({ min_price: min ?? null, max_price: max ?? null, page: null });
  }

  protected clearPrice(): void {
    this.updateQuery({ min_price: null, max_price: null, page: null });
  }

  protected clearFilters(): void {
    this.router.navigate(['/shop']);
  }

  protected previousPage(): void {
    this.setPage((this.filters().page ?? 1) - 1);
  }

  protected nextPage(): void {
    this.setPage((this.filters().page ?? 1) + 1);
  }

  private setPage(page: number): void {
    this.updateQuery({ page: page <= 1 ? null : page });
  }

  private updateQuery(queryParams: Record<string, string | number | null>): void {
    this.router.navigate(['/shop'], {
      queryParams,
      queryParamsHandling: 'merge',
    });
  }
}
