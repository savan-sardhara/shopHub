import { DatePipe } from '@angular/common';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, finalize } from 'rxjs';
import { PaginationMeta } from '../../../core/models/api.models';
import {
  SellerProductStatus,
  SellerProductSummary,
} from '../../../core/models/seller-product.models';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { PricePipe } from '../../../shared/ui/price.pipe';
import { SellerProductsService } from './seller-products.service';

const statusTabs: Array<{ label: string; value: SellerProductStatus | undefined }> = [
  { label: 'All', value: undefined },
  { label: 'Active', value: 'active' },
  { label: 'Draft', value: 'draft' },
  { label: 'Archived', value: 'archived' },
];

const emptyMeta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };

const parseStatus = (value: string | null): SellerProductStatus | undefined =>
  value === 'active' || value === 'draft' || value === 'archived' ? value : undefined;

@Component({
  selector: 'app-seller-products',
  imports: [DatePipe, FormsModule, RouterLink, PricePipe],
  templateUrl: './seller-products.html',
})
export class SellerProductsPage {
  private readonly productsService = inject(SellerProductsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(ConfirmDialogService);

  protected readonly tabs = statusTabs;
  protected readonly status = signal<SellerProductStatus | undefined>(
    parseStatus(this.route.snapshot.queryParamMap.get('status')),
  );
  protected readonly query = signal('');
  protected readonly appliedQuery = signal('');
  protected readonly page = signal(1);
  protected readonly archivingId = signal<string | null>(null);
  protected readonly restoringId = signal<string | null>(null);
  protected readonly message = signal('');
  protected readonly errorMessage = signal('');

  protected readonly filters = computed(() => ({
    status: this.status(),
    q: this.appliedQuery() || undefined,
    page: this.page(),
    limit: 20,
  }));

  protected readonly products = resource({
    params: () => this.filters(),
    loader: ({ params }) => firstValueFrom(this.productsService.list(params)),
    defaultValue: { items: [] as SellerProductSummary[], meta: emptyMeta },
  });

  protected readonly meta = computed(() => this.products.value().meta ?? emptyMeta);
  protected readonly isLoading = computed(() => this.products.status() === 'loading');

  constructor() {
    inject(Title).setTitle('Your products · ShopHub Seller');

    const state = window.history.state as { sellerMessage?: string } | null;
    if (state?.sellerMessage) {
      this.message.set(state.sellerMessage);
      window.history.replaceState({ ...state, sellerMessage: null }, '');
    }
  }

  protected selectStatus(status: SellerProductStatus | undefined): void {
    this.status.set(status);
    this.page.set(1);
    this.message.set('');
    this.errorMessage.set('');
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: status ? { status } : {},
      replaceUrl: true,
    });
  }

  protected search(): void {
    this.appliedQuery.set(this.query().trim());
    this.page.set(1);
  }

  protected previousPage(): void {
    this.page.set(Math.max(1, this.page() - 1));
  }

  protected nextPage(): void {
    this.page.set(Math.min(this.meta().totalPages || 1, this.page() + 1));
  }

  protected restore(product: SellerProductSummary): void {
    this.message.set('');
    this.errorMessage.set('');
    this.restoringId.set(product.id);
    this.productsService
      .restore(product.id)
      .pipe(finalize(() => this.restoringId.set(null)))
      .subscribe({
        next: () => {
          this.products.reload();
          this.message.set(`${product.title} restored to draft.`);
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not restore this product.'));
        },
      });
  }

  protected async archive(product: SellerProductSummary): Promise<void> {
    const confirmed = await this.dialog.confirm({
      title: `Archive “${product.title}”?`,
      message:
        'This product will disappear from the shop immediately. You can restore it to draft later.',
      confirmLabel: 'Archive product',
      cancelLabel: 'Keep active',
      tone: 'danger',
    });
    if (!confirmed) {
      return;
    }

    this.message.set('');
    this.errorMessage.set('');
    this.archivingId.set(product.id);
    this.productsService
      .archive(product.id)
      .pipe(finalize(() => this.archivingId.set(null)))
      .subscribe({
        next: () => {
          this.products.reload();
          this.message.set(`${product.title} archived.`);
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not archive this product.'));
        },
      });
  }
}
