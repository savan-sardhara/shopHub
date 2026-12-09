import { OrderStatus, PaymentStatus } from '../../core/models/order.models';

const orderLabels: Record<OrderStatus, string> = {
  pending_payment: 'Awaiting payment',
  placed: 'Placed',
  confirmed: 'Confirmed',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const paymentLabels: Record<PaymentStatus, string> = {
  pending: 'Payment pending',
  paid: 'Paid',
  failed: 'Payment failed',
  refunded: 'Refunded',
};

export const orderStatusLabel = (status: OrderStatus): string => orderLabels[status];

export const paymentStatusLabel = (status: PaymentStatus): string => paymentLabels[status];

export const orderStatusClass = (status: OrderStatus): string => {
  switch (status) {
    case 'delivered':
      return 'bg-forest text-white';
    case 'cancelled':
      return 'bg-terracotta/10 text-terracotta';
    case 'pending_payment':
      return 'bg-terracotta/10 text-terracotta';
    case 'shipped':
    case 'packed':
      return 'bg-forest/10 text-forest';
    default:
      return 'bg-citrus text-forest';
  }
};

export const paymentStatusClass = (status: PaymentStatus): string => {
  switch (status) {
    case 'paid':
      return 'bg-forest/10 text-forest';
    case 'failed':
    case 'refunded':
      return 'bg-terracotta/10 text-terracotta';
    default:
      return 'bg-canvas text-muted';
  }
};
