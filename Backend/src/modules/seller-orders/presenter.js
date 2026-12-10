const { getPublicUrl } = require('../../infra/storage');
const {
  presentOrderItem,
  presentShippingAddress,
  presentStatusHistory,
} = require('../orders/presenter');

const toIsoString = (value) => {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value ? String(value) : null;
};

const toNumber = (value) => Number(value || 0);

const presentSellerOrderSummary = (row) => {
  const sellerLineCount = toNumber(row.seller_line_count);
  const allLineCount = toNumber(row.all_line_count);

  return {
    id: row.id,
    orderNumber: row.order_number,
    status: row.status,
    paymentStatus: row.payment_status,
    currency: row.currency,
    sellerSubtotalPaise: toNumber(row.seller_subtotal_paise),
    sellerItemCount: toNumber(row.seller_item_count),
    sellerLineCount,
    orderSubtotalPaise: toNumber(row.subtotal_paise),
    orderShippingPaise: toNumber(row.shipping_paise),
    orderTotalPaise: toNumber(row.total_paise),
    orderItemCount: toNumber(row.item_count),
    isFullyOwned: sellerLineCount > 0 && sellerLineCount === allLineCount,
    customerName: row.customer_name || null,
    customerEmail: row.customer_email || null,
    placedAt: toIsoString(row.placed_at),
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
    preview: {
      title: row.preview_title || null,
      imageUrl: row.preview_image_key ? getPublicUrl(row.preview_image_key) : null,
    },
  };
};

const presentSellerOrder = (row, itemRows, historyRows) => ({
  ...presentSellerOrderSummary(row),
  shippingAddress: presentShippingAddress(row.shipping_address),
  items: itemRows.map(presentOrderItem),
  statusHistory: historyRows.map(presentStatusHistory),
});

const presentSellerPayment = (row) => ({
  id: row.id,
  orderId: row.order_id,
  orderNumber: row.order_number,
  provider: row.provider,
  providerPaymentId: row.provider_payment_id || null,
  amountPaise: toNumber(row.amount_paise),
  currency: row.currency,
  status: row.status,
  method: row.method || null,
  failureCode: row.failure_code || null,
  failureDescription: row.failure_description || null,
  capturedAt: toIsoString(row.captured_at),
  createdAt: toIsoString(row.created_at),
  orderStatus: row.order_status,
  orderPaymentStatus: row.order_payment_status,
  customerName: row.customer_name || null,
  sellerSubtotalPaise: toNumber(row.seller_subtotal_paise),
  sellerItemCount: toNumber(row.seller_item_count),
  refundedPaise: toNumber(row.refunded_paise),
});

const presentSellerRefund = (row) => ({
  id: row.id,
  paymentId: row.payment_id,
  orderId: row.order_id,
  orderNumber: row.order_number,
  providerRefundId: row.provider_refund_id,
  amountPaise: toNumber(row.amount_paise),
  status: row.status,
  reason: row.reason || null,
  method: row.method || null,
  processedAt: toIsoString(row.processed_at),
  createdAt: toIsoString(row.created_at),
  orderStatus: row.order_status,
  customerName: row.customer_name || null,
  sellerSubtotalPaise: toNumber(row.seller_subtotal_paise),
});

const presentSellerOrderStats = (row) => ({
  totalOrders: toNumber(row.total_orders),
  openOrders: toNumber(row.open_orders),
  deliveredOrders: toNumber(row.delivered_orders),
  cancelledOrders: toNumber(row.cancelled_orders),
  salesPaise: toNumber(row.sales_paise),
  openValuePaise: toNumber(row.open_value_paise),
  pendingRefunds: toNumber(row.pending_refunds),
  refundedPaise: toNumber(row.refunded_paise),
});

module.exports = {
  presentSellerOrderSummary,
  presentSellerOrder,
  presentSellerPayment,
  presentSellerRefund,
  presentSellerOrderStats,
};
