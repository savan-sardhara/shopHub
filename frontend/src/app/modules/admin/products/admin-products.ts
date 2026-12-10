import { Component, computed, inject, resource, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { finalize, firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { PricePipe } from '../../../shared/ui/price.pipe';
import { AdminProduct, AdminProductStatus, AdminService } from '../admin.service';

type FeaturedFilter = '' | 'true' | 'false';

@Component({
  selector: 'app-admin-products',
  imports: [PricePipe, RouterLink],
  templateUrl: './admin-products.html',
})
export class AdminProductsPage {
  private readonly admin = inject(AdminService);

  protected readonly query = signal('');
  protected readonly status = signal<'' | AdminProductStatus>('');
  protected readonly featured = signal<FeaturedFilter>('');
  protected readonly page = signal(1);
  protected readonly togglingId = signal<string | null>(null);
  protected readonly message = signal('');
  protected readonly errorMessage = signal('');

  protected readonly filters = computed(() => ({
    q: this.query().trim() || undefined,
    status: this.status() || undefined,
    featured: this.featured() === '' ? undefined : this.featured() === 'true',
    page: this.page(),
    limit: 20,
  }));

  protected readonly products = resource({
    params: () => this.filters(),
    loader: ({ params }) => firstValueFrom(this.admin.listProducts(params)),
    defaultValue: {
      items: [] as AdminProduct[],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    },
  });

  protected readonly meta = computed(() => this.products.value().meta);
  protected readonly isLoading = computed(() => this.products.status() === 'loading');

  constructor() {
    inject(Title).setTitle('Featured products · ShopHub Admin');
  }

  protected setQuery(value: string): void {
    this.query.set(value);
    this.page.set(1);
  }

  protected setStatus(value: string): void {
    this.status.set(value as '' | AdminProductStatus);
    this.page.set(1);
  }

  protected setFeatured(value: string): void {
    this.featured.set(value as FeaturedFilter);
    this.page.set(1);
  }

  protected toggleFeatured(product: AdminProduct): void {
    if (product.status !== 'active' && !product.isFeatured) {
      return;
    }

    this.message.set('');
    this.errorMessage.set('');
    this.togglingId.set(product.id);
    this.admin
      .setProductFeatured(product.id, !product.isFeatured)
      .pipe(finalize(() => this.togglingId.set(null)))
      .subscribe({
        next: (updated) => {
          this.products.reload();
          this.message.set(
            updated.isFeatured
              ? `${updated.title} added to the homepage edit.`
              : `${updated.title} removed from the homepage edit.`,
          );
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not update this product.'));
        },
      });
  }

  protected statusTone(status: AdminProductStatus): string {
    if (status === 'active') {
      return 'bg-forest/10 text-forest';
    }
    if (status === 'archived') {
      return 'bg-terracotta/10 text-terracotta';
    }
    return 'bg-citrus text-forest';
  }

  protected previousPage(): void {
    this.page.set(Math.max(1, this.page() - 1));
  }

  protected nextPage(): void {
    this.page.set(Math.min(this.meta().totalPages || 1, this.page() + 1));
  }
}
