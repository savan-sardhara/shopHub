import { PaginationMeta } from './api.models';

export type ReturnStatus = 'requested' | 'approved' | 'rejected' | 'refunded';

export interface ReturnProduct {
  id: string;
  title: string | null;
  slug: string | null;
  imageUrl: string | null;
}

export interface ReturnRequest {
  id: string;
  returnNumber: string;
  orderId: string;
  orderNumber: string;
  orderItemId: string;
  orderStatus: string;
  paymentStatus: string;
  product: ReturnProduct;
  quantity: number;
  orderedQuantity: number;
  unitPricePaise: number;
  refundAmountPaise: number;
  reason: string;
  comment: string | null;
  status: ReturnStatus;
  resolutionNote: string | null;
  refundId: string | null;
  customerName: string | null;
  customerEmail: string | null;
  sellerStoreName: string | null;
  requestedAt: string;
  reviewedAt: string | null;
  refundedAt: string | null;
  updatedAt: string;
}

export interface CreateReturnPayload {
  orderItemId: string;
  reason: string;
  comment?: string;
}

export interface ReturnListFilters {
  status?: ReturnStatus;
  q?: string;
  page?: number;
  limit?: number;
}

export interface ReturnListResult {
  items: ReturnRequest[];
  meta: PaginationMeta;
}

export interface UpdateReturnStatusPayload {
  status: 'approved' | 'rejected';
  note?: string;
}
