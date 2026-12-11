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
import { ReturnRequest } from '../../core/models/return.models';
import { apiErrorMessage } from '../../core/utils/api-error';
import { ConfirmDialogService } from '../../shared/ui/confirm-dialog/confirm-dialog.service';
import { PricePipe } from '../../shared/ui/price.pipe';
import { CartService } from '../cart/cart.service';
import { ReturnsService } from '../returns/returns.service';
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
  private readonly cart = inject(CartService);
  private readonly returnsService = inject(ReturnsService);
  private readonly razorpay = inject(RazorpayCheckoutService);
  private readonly route = inject(ActivatedRoute);
  private readonly title = inject(Title);
  private readonly dialog = inject(ConfirmDialogService);

  private readonly orderId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('id') ?? '' },
  );

  protected readonly justPlaced = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('placed') === '1')),
    { initialValue: this.route.snapshot.queryParamMap.get('placed') === '1' },
  );

  protected readonly paymentOutcome = toSignal<'failed' | 'pending' | null>(
    this.route.queryParamMap.pipe(
      map((params) => {
        const outcome = params.get('payment');
        return outcome === 'failed' || outcome === 'pending' ? outcome : null;
      }),
    ),
    { initialValue: null },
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
  protected readonly returns = resource({
    params: () => ({ orderId: this.order()?.id ?? '' }),
    loader: ({ params }) =>
      params.orderId
        ? firstValueFrom(this.returnsService.listForOrder(params.orderId))
        : Promise.resolve([] as ReturnRequest[]),
    defaultValue: [] as ReturnRequest[],
  });

  protected readonly processingPayment = signal(false);
  protected readonly cancelling = signal(false);
  protected readonly returningId = signal<string | null>(null);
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

  protected returnForItem(itemId: string): ReturnRequest | undefined {
    return this.returns.value().find((item) => item.orderItemId === itemId);
  }

  protected canReturn(itemId: string): boolean {
    return this.order()?.status === 'delivered' && !this.returnForItem(itemId);
  }

  protected async requestReturn(itemId: string): Promise<void> {
    const order = this.order();
    const line = order?.items.find((item) => item.id === itemId);
    if (!order || !line || !this.canReturn(itemId) || this.returningId()) {
      return;
    }

    const reason = await this.dialog.requestReason({
      title: `Return ${line.title}?`,
      message: `This requests a return for all ${line.quantity} unit${line.quantity === 1 ? '' : 's'} and a refund of ${this.money(line.lineTotalPaise)} to your original payment method. The seller will review it first.`,
      reasonLabel: 'Why are you returning this?',
      reasonPlaceholder: 'Tell the seller what went wrong.',
      reasonMinLength: 10,
      reasonOptions: [
        'Damaged or faulty',
        'Not as described',
        'Wrong item received',
        'Size or fit issue',
        'Changed my mind',
      ],
      confirmLabel: 'Request return',
      cancelLabel: 'Keep item',
      tone: 'danger',
    });
    if (!reason) {
      return;
    }

    this.actionError.set('');
    this.returningId.set(itemId);
    this.returnsService.create(order.id, { orderItemId: itemId, reason }).subscribe({
      next: () => {
        this.returningId.set(null);
        this.returns.reload();
      },
      error: (error: unknown) => {
        this.returningId.set(null);
        this.actionError.set(apiErrorMessage(error, 'We could not request this return.'));
      },
    });
  }

  protected returnTone(status: ReturnRequest['status']): string {
    if (status === 'requested') {
      return 'bg-citrus/60 text-forest';
    }
    if (status === 'approved') {
      return 'bg-forest/10 text-forest';
    }
    if (status === 'rejected') {
      return 'bg-terracotta/10 text-terracotta';
    }
    return 'bg-canvas text-muted';
  }

  protected money(value: number): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(value / 100);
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
    const reason = await this.dialog.requestReason({
      title: `Cancel ${order.orderNumber}?`,
      message: `This cannot be undone.${refundNote}`,
      reasonLabel: 'Why are you cancelling?',
      reasonPlaceholder: 'A short reason helps the seller improve.',
      reasonMinLength: 5,
      reasonOptions: [
        'Changed my mind',
        'Ordered by mistake',
        'Found a better price',
        'Delivery is taking too long',
      ],
      confirmLabel: order.paymentStatus === 'paid' ? 'Cancel and refund' : 'Cancel order',
      cancelLabel: 'Keep order',
      tone: 'danger',
    });
    if (reason === null) {
      return;
    }

    this.actionError.set('');
    this.cancelling.set(true);
    try {
      await firstValueFrom(this.ordersService.cancelOrder(order.id, reason));
      this.cart.refresh();
      this.detail.reload();
    } catch (error) {
      this.actionError.set(apiErrorMessage(error, 'We could not cancel this order.'));
    } finally {
      this.cancelling.set(false);
    }
  }
}
