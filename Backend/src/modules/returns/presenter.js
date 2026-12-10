const { getPublicUrl } = require('../../infra/storage');

const toIsoString = (value) => {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value ? String(value) : null;
};

const toNumber = (value) => Number(value || 0);

const presentReturn = (row) => ({
  id: row.id,
  returnNumber: row.return_number,
  orderId: row.order_id,
  orderNumber: row.order_number,
  orderItemId: row.order_item_id,
  orderStatus: row.order_status,
  paymentStatus: row.order_payment_status,
  product: {
    id: row.product_id,
    title: row.product_title || null,
    slug: row.product_slug || null,
    imageUrl: row.image_key ? getPublicUrl(row.image_key) : null,
  },
  quantity: toNumber(row.quantity),
  orderedQuantity: toNumber(row.ordered_quantity),
  unitPricePaise: toNumber(row.unit_price_paise),
  refundAmountPaise: toNumber(row.refund_amount_paise),
  reason: row.reason,
  comment: row.comment || null,
  status: row.status,
  resolutionNote: row.resolution_note || null,
  refundId: row.refund_id || null,
  customerName: row.customer_name || null,
  customerEmail: row.customer_email || null,
  sellerStoreName: row.seller_store_name || null,
  requestedAt: toIsoString(row.created_at),
  reviewedAt: toIsoString(row.reviewed_at),
  refundedAt: toIsoString(row.refunded_at),
  updatedAt: toIsoString(row.updated_at),
});

module.exports = { presentReturn };
