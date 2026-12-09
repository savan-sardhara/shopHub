import { DatePipe } from '@angular/common';
import { Component, computed, inject, resource } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { PaginationMeta } from '../../core/models/api.models';
import { OrderSummary } from '../../core/models/order.models';
import { PricePipe } from '../../shared/ui/price.pipe';
import {
  orderStatusClass,
  orderStatusLabel,
  paymentStatusClass,
  paymentStatusLabel,
} from './order-status';
import { OrdersService } from './orders.service';

const emptyMeta: PaginationMeta = { page: 1, limit: 10, total: 0, totalPages: 1 };

const readPage = (value: string | null): number => {
  const page = Number(value ?? 1);
  return Number.isInteger(page) && page >= 1 ? page : 1;
};

@Component({
  selector: 'app-orders',
  imports: [RouterLink, PricePipe, DatePipe],
  templateUrl: './orders.html',
})
export class OrdersPage {
  private readonly ordersService = inject(OrdersService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly page = toSignal(
    this.route.queryParamMap.pipe(map((params) => readPage(params.get('page')))),
    { initialValue: readPage(this.route.snapshot.queryParamMap.get('page')) },
  );

  protected readonly result = resource({
    params: () => this.page(),
    loader: ({ params: page }) =>
      firstValueFrom(this.ordersService.listOrders({ page, limit: 10 })),
  });

  protected readonly orders = computed<OrderSummary[]>(() =>
    this.result.hasValue() ? this.result.value().items : [],
  );
  protected readonly meta = computed<PaginationMeta>(() =>
    this.result.hasValue() ? this.result.value().meta : emptyMeta,
  );
  protected readonly isLoading = computed(() => this.result.status() === 'loading');
  protected readonly hasError = computed(() => this.result.status() === 'error');
  protected readonly hasNext = computed(() => this.meta().page < this.meta().totalPages);
  protected readonly hasPrevious = computed(() => this.meta().page > 1);
  protected readonly statusLabel = orderStatusLabel;
  protected readonly statusClass = orderStatusClass;
  protected readonly paymentLabel = paymentStatusLabel;
  protected readonly paymentClass = paymentStatusClass;

  constructor() {
    inject(Title).setTitle('Your orders · ShopHub');
  }

  protected goToPage(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page },
      queryParamsHandling: 'merge',
    });
  }

  protected retry(): void {
    this.result.reload();
  }
}
