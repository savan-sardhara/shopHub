const { getPublicUrl } = require('../../infra/storage');

const toIsoString = (value) => {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value ? String(value) : null;
};

const toNumber = (value) => Number(value || 0);

const presentShippingAddress = (address) => {
  if (!address || typeof address !== 'object') {
    return null;
  }
  return {
    label: address.label || null,
    fullName: address.fullName,
    phone: address.phone,
    line1: address.line1,
    line2: address.line2 || null,
    city: address.city,
    state: address.state,
    postalCode: address.postalCode,
    country: address.country,
  };
};

const presentOrderItem = (row) => ({
  id: row.id,
  productId: row.product_id,
  slug: row.product_slug,
  title: row.title,
  brand: row.brand,
  imageUrl: row.image_key ? getPublicUrl(row.image_key) : null,
  unitPricePaise: toNumber(row.unit_price_paise),
  quantity: toNumber(row.quantity),
  lineTotalPaise: toNumber(row.line_total_paise),
  seller: row.seller_id
    ? {
        id: row.seller_id,
        storeName: row.seller_store_name || null,
        storeSlug: row.seller_store_slug || null,
      }
    : null,
});

const presentStatusHistory = (row) => ({
  id: row.id,
  fromStatus: row.from_status || null,
  toStatus: row.to_status,
  note: row.note || null,
  createdAt: toIsoString(row.created_at),
});

const presentOrderSummary = (row) => ({
  id: row.id,
  orderNumber: row.order_number,
  status: row.status,
  paymentStatus: row.payment_status,
  currency: row.currency,
  subtotalPaise: toNumber(row.subtotal_paise),
  shippingPaise: toNumber(row.shipping_paise),
  totalPaise: toNumber(row.total_paise),
  itemCount: toNumber(row.item_count),
  paymentExpiresAt: toIsoString(row.payment_expires_at),
  placedAt: toIsoString(row.placed_at),
  preview: {
    title: row.preview_title || null,
    imageUrl: row.preview_image_key ? getPublicUrl(row.preview_image_key) : null,
  },
});

const presentOrder = (row, itemRows, historyRows) => ({
  ...presentOrderSummary(row),
  shippingAddress: presentShippingAddress(row.shipping_address),
  items: itemRows.map(presentOrderItem),
  statusHistory: historyRows.map(presentStatusHistory),
  createdAt: toIsoString(row.created_at),
  updatedAt: toIsoString(row.updated_at),
});

module.exports = {
  presentOrderSummary,
  presentOrder,
  presentOrderItem,
  presentStatusHistory,
  presentShippingAddress,
};
