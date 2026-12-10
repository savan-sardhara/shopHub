import { DatePipe } from '@angular/common';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PaginationMeta } from '../../../core/models/api.models';
import { OrderStatus } from '../../../core/models/order.models';
import { SellerOrderSummary } from '../../../core/models/seller-order.models';
import { PricePipe } from '../../../shared/ui/price.pipe';
import { SellerOrdersService } from './seller-orders.service';
import {
  orderStatusLabel,
  orderStatusTone,
  paymentStatusLabel,
  paymentStatusTone,
} from '../seller-status';

const emptyMeta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };

const statusOptions: Array<{ label: string; value: OrderStatus | undefined }> = [
  { label: 'All orders', value: undefined },
  { label: 'New', value: 'placed' },
  { label: 'Payment pending', value: 'pending_payment' },
  { label: 'Confirmed', value: 'confirmed' },
  { label: 'Packed', value: 'packed' },
  { label: 'Shipped', value: 'shipped' },
  { label: 'Delivered', value: 'delivered' },
  { label: 'Cancelled', value: 'cancelled' },
];

const parseStatus = (value: string | null): OrderStatus | undefined =>
  statusOptions.find((option) => option.value === value)?.value;

@Component({
  selector: 'app-seller-orders',
  imports: [DatePipe, FormsModule, RouterLink, PricePipe],
  templateUrl: './seller-orders.html',
})
export class SellerOrdersPage {
  private readonly ordersService = inject(SellerOrdersService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly statusOptions = statusOptions;
  protected readonly status = signal<OrderStatus | undefined>(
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

  protected readonly orders = resource({
    params: () => this.filters(),
    loader: ({ params }) => firstValueFrom(this.ordersService.list(params)),
    defaultValue: { items: [] as SellerOrderSummary[], meta: emptyMeta },
  });

  protected readonly stats = resource({
    loader: () => firstValueFrom(this.ordersService.getStats()),
  });

  protected readonly meta = computed(() => this.orders.value().meta ?? emptyMeta);
  protected readonly isLoading = computed(() => this.orders.status() === 'loading');

  protected readonly orderStatusLabel = orderStatusLabel;
  protected readonly orderStatusTone = orderStatusTone;
  protected readonly paymentStatusLabel = paymentStatusLabel;
  protected readonly paymentStatusTone = paymentStatusTone;

  constructor() {
    inject(Title).setTitle('Orders · ShopHub Seller');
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
