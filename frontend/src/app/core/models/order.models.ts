import { PaginationMeta } from './api.models';

export type OrderStatus =
  'pending_payment' | 'placed' | 'confirmed' | 'packed' | 'shipped' | 'delivered' | 'cancelled';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export interface OrderShippingAddress {
  label: string | null;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface OrderItem {
  id: string;
  productId: string;
  slug: string;
  title: string;
  brand: string;
  imageUrl: string | null;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
  seller: {
    id: string;
    storeName: string | null;
    storeSlug: string | null;
  } | null;
}

export interface OrderStatusEvent {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  note: string | null;
  createdAt: string;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  currency: string;
  subtotalPaise: number;
  shippingPaise: number;
  totalPaise: number;
  itemCount: number;
  paymentExpiresAt: string | null;
  placedAt: string;
  preview: {
    title: string | null;
    imageUrl: string | null;
  };
}

export interface OrderDetail extends OrderSummary {
  shippingAddress: OrderShippingAddress | null;
  items: OrderItem[];
  statusHistory: OrderStatusEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrderPayload {
  addressId: string;
  itemIds?: string[];
}

export interface OrderListFilters {
  page?: number;
  limit?: number;
}

export interface OrderListResult {
  items: OrderSummary[];
  meta: PaginationMeta;
}
