import { Component, computed, inject, resource } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Category, ProductListResult } from '../../core/models/catalog.models';
import { ProductCard } from '../../shared/ui/product-card/product-card';
import { CatalogService } from '../catalog/catalog.service';

const emptyResult: ProductListResult = {
  items: [],
  meta: { page: 1, limit: 24, total: 0, totalPages: 0 },
};

@Component({
  selector: 'app-search',
  imports: [RouterLink, ProductCard],
  templateUrl: './search.html',
})
export class SearchPage {
  private readonly catalog = inject(CatalogService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  protected readonly query = computed(() => this.queryParams().get('q')?.trim() ?? '');

  protected readonly categories = resource({
    loader: () => firstValueFrom(this.catalog.getCategories()),
    defaultValue: [] as Category[],
  });

  protected readonly results = resource({
    params: () => this.query(),
    loader: ({ params }) =>
      firstValueFrom(
        this.catalog.listProducts(
          params ? { q: params, limit: 24 } : { featured: true, sort: 'featured', limit: 12 },
        ),
      ),
    defaultValue: emptyResult,
  });

  protected readonly items = computed(() => this.results.value().items);
  protected readonly isLoading = computed(() => this.results.status() === 'loading');
  protected readonly hasError = computed(() => this.results.status() === 'error');

  constructor() {
    inject(Title).setTitle('Search · ShopHub');
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const input = form.elements.namedItem('q') as HTMLInputElement | null;
    const q = input?.value.trim() ?? '';
    void this.router.navigate(['/search'], { queryParams: q ? { q } : {} });
  }

  protected retry(): void {
    this.results.reload();
  }
}
