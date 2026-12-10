import { OrderStatus, PaymentStatus } from '../../core/models/order.models';
import {
  SellerPaymentAttemptStatus,
  SellerRefundStatus,
} from '../../core/models/seller-order.models';

const orderLabels: Record<OrderStatus, string> = {
  pending_payment: 'Payment pending',
  placed: 'New',
  confirmed: 'Confirmed',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const orderTones: Record<OrderStatus, string> = {
  pending_payment: 'bg-citrus/60 text-forest',
  placed: 'bg-terracotta/10 text-terracotta',
  confirmed: 'bg-forest/10 text-forest',
  packed: 'bg-forest/10 text-forest',
  shipped: 'bg-forest/10 text-forest',
  delivered: 'bg-forest text-white',
  cancelled: 'bg-hairline text-muted',
};

const paymentLabels: Record<PaymentStatus, string> = {
  pending: 'Payment pending',
  paid: 'Paid',
  failed: 'Payment failed',
  refunded: 'Refunded',
};

const paymentTones: Record<PaymentStatus, string> = {
  pending: 'bg-citrus/60 text-forest',
  paid: 'bg-forest/10 text-forest',
  failed: 'bg-terracotta/10 text-terracotta',
  refunded: 'bg-hairline text-muted',
};

const attemptLabels: Record<SellerPaymentAttemptStatus, string> = {
  created: 'Started',
  authorized: 'Authorised',
  captured: 'Captured',
  failed: 'Failed',
  expired: 'Expired',
  refunded: 'Refunded',
};

const attemptTones: Record<SellerPaymentAttemptStatus, string> = {
  created: 'bg-citrus/60 text-forest',
  authorized: 'bg-citrus/60 text-forest',
  captured: 'bg-forest/10 text-forest',
  failed: 'bg-terracotta/10 text-terracotta',
  expired: 'bg-hairline text-muted',
  refunded: 'bg-hairline text-muted',
};

const refundLabels: Record<SellerRefundStatus, string> = {
  pending: 'Processing',
  processed: 'Refunded',
  failed: 'Failed',
};

const refundTones: Record<SellerRefundStatus, string> = {
  pending: 'bg-citrus/60 text-forest',
  processed: 'bg-forest/10 text-forest',
  failed: 'bg-terracotta/10 text-terracotta',
};

const nextActions: Partial<
  Record<OrderStatus, { status: 'confirmed' | 'packed' | 'shipped' | 'delivered'; label: string }>
> = {
  placed: { status: 'confirmed', label: 'Confirm order' },
  confirmed: { status: 'packed', label: 'Mark packed' },
  packed: { status: 'shipped', label: 'Mark shipped' },
  shipped: { status: 'delivered', label: 'Mark delivered' },
};

export const orderStatusLabel = (status: OrderStatus): string => orderLabels[status];
export const orderStatusTone = (status: OrderStatus): string => orderTones[status];
export const paymentStatusLabel = (status: PaymentStatus): string => paymentLabels[status];
export const paymentStatusTone = (status: PaymentStatus): string => paymentTones[status];
export const paymentAttemptLabel = (status: SellerPaymentAttemptStatus): string =>
  attemptLabels[status];
export const paymentAttemptTone = (status: SellerPaymentAttemptStatus): string =>
  attemptTones[status];
export const refundStatusLabel = (status: SellerRefundStatus): string => refundLabels[status];
export const refundStatusTone = (status: SellerRefundStatus): string => refundTones[status];

export const nextOrderAction = (
  status: OrderStatus,
): { status: 'confirmed' | 'packed' | 'shipped' | 'delivered'; label: string } | null =>
  nextActions[status] ?? null;

export const canRefundOrder = (order: {
  isFullyOwned: boolean;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
}): boolean =>
  order.isFullyOwned &&
  order.paymentStatus === 'paid' &&
  !['cancelled', 'shipped', 'delivered'].includes(order.status);
