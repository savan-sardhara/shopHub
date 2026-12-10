import { DatePipe } from '@angular/common';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PaginationMeta } from '../../../core/models/api.models';
import { SellerRefund, SellerRefundStatus } from '../../../core/models/seller-order.models';
import { PricePipe } from '../../../shared/ui/price.pipe';
import { SellerOrdersService } from '../orders/seller-orders.service';
import { refundStatusLabel, refundStatusTone } from '../seller-status';

const emptyMeta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };

const statusOptions: Array<{ label: string; value: SellerRefundStatus | undefined }> = [
  { label: 'All refunds', value: undefined },
  { label: 'Processing', value: 'pending' },
  { label: 'Refunded', value: 'processed' },
  { label: 'Failed', value: 'failed' },
];

const parseStatus = (value: string | null): SellerRefundStatus | undefined =>
  statusOptions.find((option) => option.value === value)?.value;

@Component({
  selector: 'app-seller-refunds',
  imports: [DatePipe, RouterLink, PricePipe],
  templateUrl: './seller-refunds.html',
})
export class SellerRefundsPage {
  private readonly ordersService = inject(SellerOrdersService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly statusOptions = statusOptions;
  protected readonly status = signal<SellerRefundStatus | undefined>(
    parseStatus(this.route.snapshot.queryParamMap.get('status')),
  );
  protected readonly query = signal('');
  protected readonly appliedQuery = signal('');
  protected readonly page = signal(1);

  protected readonly filters = computed(() => ({
    status: this.status(),
    q: this.appliedQuery() || undefined,
    page: this.page(),
    limit: 20,
  }));

  protected readonly refunds = resource({
    params: () => this.filters(),
    loader: ({ params }) => firstValueFrom(this.ordersService.listRefunds(params)),
    defaultValue: { items: [] as SellerRefund[], meta: emptyMeta },
  });

  protected readonly stats = resource({
    loader: () => firstValueFrom(this.ordersService.getStats()),
  });

  protected readonly meta = computed(() => this.refunds.value().meta ?? emptyMeta);
  protected readonly isLoading = computed(() => this.refunds.status() === 'loading');

  protected readonly refundStatusLabel = refundStatusLabel;
  protected readonly refundStatusTone = refundStatusTone;

  constructor() {
    inject(Title).setTitle('Refunds · ShopHub Seller');
  }

  protected selectStatus(value: string): void {
    const status = parseStatus(value || null);
    this.status.set(status);
    this.page.set(1);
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
}
