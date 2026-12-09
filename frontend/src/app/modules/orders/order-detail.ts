import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import {
  RazorpayCheckoutDismissed,
  RazorpayCheckoutFailed,
  RazorpayCheckoutService,
} from '../../core/payments/razorpay-checkout.service';
import { apiErrorMessage } from '../../core/utils/api-error';
import { PricePipe } from '../../shared/ui/price.pipe';
import {
  orderStatusClass,
  orderStatusLabel,
  paymentStatusClass,
  paymentStatusLabel,
} from './order-status';
import { OrdersService } from './orders.service';

@Component({
  selector: 'app-order-detail',
  imports: [RouterLink, PricePipe, DatePipe],
  templateUrl: './order-detail.html',
})
export class OrderDetailPage {
  private readonly ordersService = inject(OrdersService);
  private readonly razorpay = inject(RazorpayCheckoutService);
  private readonly route = inject(ActivatedRoute);
  private readonly title = inject(Title);

  private readonly orderId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('id') ?? '' },
  );

  protected readonly justPlaced = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('placed') === '1')),
    { initialValue: this.route.snapshot.queryParamMap.get('placed') === '1' },
  );

  protected readonly detail = resource({
    params: () => this.orderId(),
    loader: ({ params: id }) => firstValueFrom(this.ordersService.getOrder(id)),
  });

  protected readonly order = computed(() =>
    this.detail.hasValue() ? this.detail.value() : undefined,
  );
  protected readonly isLoading = computed(() => this.detail.status() === 'loading');
  protected readonly hasError = computed(() => this.detail.status() === 'error');
  protected readonly statusLabel = orderStatusLabel;
  protected readonly statusClass = orderStatusClass;
  protected readonly paymentLabel = paymentStatusLabel;
  protected readonly paymentClass = paymentStatusClass;
  protected readonly processingPayment = signal(false);
  protected readonly cancelling = signal(false);
  protected readonly actionError = signal('');
  protected readonly canPay = computed(() => {
    const order = this.order();
    return Boolean(
      order && order.status === 'pending_payment' && order.paymentStatus === 'pending',
    );
  });
  protected readonly canCancel = computed(() => {
    const status = this.order()?.status;
    if (!status) {
      return false;
    }
    return !['cancelled', 'shipped', 'delivered'].includes(status);
  });

  constructor() {
    effect(() => {
      const order = this.order();
      if (order) {
        this.title.setTitle(`Order ${order.orderNumber} · ShopHub`);
      } else if (this.detail.status() === 'error') {
        this.title.setTitle('Order unavailable · ShopHub');
      }
    });
  }

  protected retry(): void {
    this.detail.reload();
  }

  protected async payNow(): Promise<void> {
    const order = this.order();
    if (!order || !this.canPay()) {
      return;
    }

    this.actionError.set('');
    this.processingPayment.set(true);
    try {
      const session = await firstValueFrom(this.ordersService.createPayment(order.id));
      const payment = await this.razorpay.open(session.payment);
      await firstValueFrom(
        this.ordersService.verifyPayment({
          razorpayOrderId: payment.razorpay_order_id,
          razorpayPaymentId: payment.razorpay_payment_id,
          razorpaySignature: payment.razorpay_signature,
        }),
      );
      this.detail.reload();
    } catch (error) {
      if (error instanceof RazorpayCheckoutDismissed) {
        return;
      }
      if (error instanceof RazorpayCheckoutFailed) {
        this.actionError.set(error.message);
        return;
      }
      this.actionError.set(apiErrorMessage(error, 'We could not complete the payment.'));
    } finally {
      this.processingPayment.set(false);
    }
  }

  protected async cancelOrder(): Promise<void> {
    const order = this.order();
    if (!order || !this.canCancel()) {
      return;
    }

    const refundNote =
      order.paymentStatus === 'paid'
        ? ' Your payment will be refunded to the original payment method.'
        : '';
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`Cancel ${order.orderNumber}?${refundNote}`)
    ) {
      return;
    }

    this.actionError.set('');
    this.cancelling.set(true);
    try {
      await firstValueFrom(this.ordersService.cancelOrder(order.id, 'Cancelled by customer'));
      this.detail.reload();
    } catch (error) {
      this.actionError.set(apiErrorMessage(error, 'We could not cancel this order.'));
    } finally {
      this.cancelling.set(false);
    }
  }
}
