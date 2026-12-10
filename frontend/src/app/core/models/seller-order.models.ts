import { PaginationMeta } from './api.models';
import {
  OrderItem,
  OrderShippingAddress,
  OrderStatus,
  OrderStatusEvent,
  PaymentStatus,
} from './order.models';

export type SellerPaymentAttemptStatus =
  'created' | 'authorized' | 'captured' | 'failed' | 'expired' | 'refunded';
export type SellerRefundStatus = 'pending' | 'processed' | 'failed';

export interface SellerOrderSummary {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  currency: string;
  sellerSubtotalPaise: number;
  sellerItemCount: number;
  sellerLineCount: number;
  orderSubtotalPaise: number;
  orderShippingPaise: number;
  orderTotalPaise: number;
  orderItemCount: number;
  isFullyOwned: boolean;
  customerName: string | null;
  customerEmail: string | null;
  placedAt: string;
  createdAt: string;
  updatedAt: string;
  preview: {
    title: string | null;
    imageUrl: string | null;
  };
}

export interface SellerOrderDetail extends SellerOrderSummary {
  shippingAddress: OrderShippingAddress | null;
  items: OrderItem[];
  statusHistory: OrderStatusEvent[];
}

export interface SellerOrderStats {
  totalOrders: number;
  openOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  salesPaise: number;
  openValuePaise: number;
  pendingRefunds: number;
  refundedPaise: number;
}

export interface SellerPayment {
  id: string;
  orderId: string;
  orderNumber: string;
  provider: string;
  providerPaymentId: string | null;
  amountPaise: number;
  currency: string;
  status: SellerPaymentAttemptStatus;
  method: string | null;
  failureCode: string | null;
  failureDescription: string | null;
  capturedAt: string | null;
  createdAt: string;
  orderStatus: OrderStatus;
  orderPaymentStatus: PaymentStatus;
  customerName: string | null;
  sellerSubtotalPaise: number;
  sellerItemCount: number;
  refundedPaise: number;
}

export interface SellerRefund {
  id: string;
  paymentId: string;
  orderId: string;
  orderNumber: string;
  providerRefundId: string;
  amountPaise: number;
  status: SellerRefundStatus;
  reason: string | null;
  method: string | null;
  processedAt: string | null;
  createdAt: string;
  orderStatus: OrderStatus;
  customerName: string | null;
  sellerSubtotalPaise: number;
}

export interface SellerOrderListFilters {
  status?: OrderStatus;
  q?: string;
  page?: number;
  limit?: number;
}

export interface SellerPaymentListFilters {
  status?: SellerPaymentAttemptStatus;
  q?: string;
  page?: number;
  limit?: number;
}

export interface SellerRefundListFilters {
  status?: SellerRefundStatus;
  q?: string;
  page?: number;
  limit?: number;
}

export interface SellerOrderListResult {
  items: SellerOrderSummary[];
  meta: PaginationMeta;
}

export interface SellerPaymentListResult {
  items: SellerPayment[];
  meta: PaginationMeta;
}

export interface SellerRefundListResult {
  items: SellerRefund[];
  meta: PaginationMeta;
}
