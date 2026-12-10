import { DatePipe } from '@angular/common';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom, finalize } from 'rxjs';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { PricePipe } from '../../../shared/ui/price.pipe';
import { SellerOrdersService } from './seller-orders.service';
import {
  canRefundOrder,
  nextOrderAction,
  orderStatusLabel,
  orderStatusTone,
  paymentStatusLabel,
  paymentStatusTone,
} from '../seller-status';

@Component({
  selector: 'app-seller-order-detail',
  imports: [DatePipe, RouterLink, PricePipe],
  templateUrl: './seller-order-detail.html',
})
export class SellerOrderDetailPage {
  private readonly ordersService = inject(SellerOrdersService);
  private readonly route = inject(ActivatedRoute);

  protected readonly orderId = this.route.snapshot.paramMap.get('id') ?? '';
  protected readonly updating = signal(false);
  protected readonly refunding = signal(false);
  protected readonly refundOpen = signal(false);
  protected readonly refundReason = signal('');
  protected readonly message = signal('');
  protected readonly errorMessage = signal('');

  protected readonly order = resource({
    loader: () => firstValueFrom(this.ordersService.get(this.orderId)),
  });

  protected readonly nextAction = computed(() => {
    const order = this.order.value();
    return order ? nextOrderAction(order.status) : null;
  });
  protected readonly canRefund = computed(() => {
    const order = this.order.value();
    return order ? canRefundOrder(order) : false;
  });

  protected readonly orderStatusLabel = orderStatusLabel;
  protected readonly orderStatusTone = orderStatusTone;
  protected readonly paymentStatusLabel = paymentStatusLabel;
  protected readonly paymentStatusTone = paymentStatusTone;

  constructor() {
    inject(Title).setTitle('Order details · ShopHub Seller');
  }

  protected advance(): void {
    const action = this.nextAction();
    if (!action) {
      return;
    }

    this.message.set('');
    this.errorMessage.set('');
    this.updating.set(true);
    this.ordersService
      .updateStatus(this.orderId, action.status)
      .pipe(finalize(() => this.updating.set(false)))
      .subscribe({
        next: () => {
          this.order.reload();
          this.message.set(`Order marked ${action.status}.`);
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not update this order.'));
        },
      });
  }

  protected openRefund(): void {
    this.message.set('');
    this.errorMessage.set('');
    this.refundReason.set('');
    this.refundOpen.set(true);
  }

  protected cancelRefund(): void {
    this.refundOpen.set(false);
    this.refundReason.set('');
  }

  protected submitRefund(): void {
    const reason = this.refundReason().trim();
    if (reason.length < 5) {
      this.errorMessage.set('Add a short reason for the refund.');
      return;
    }

    this.message.set('');
    this.errorMessage.set('');
    this.refunding.set(true);
    this.ordersService
      .refund(this.orderId, reason)
      .pipe(finalize(() => this.refunding.set(false)))
      .subscribe({
        next: () => {
          this.refundOpen.set(false);
          this.refundReason.set('');
          this.order.reload();
          this.message.set('Order cancelled and refund sent to the customer.');
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not refund this order.'));
        },
      });
  }
}
