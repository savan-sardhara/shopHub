const { getPublicUrl } = require('../../infra/storage');
const { MAX_CART_QUANTITY, calculateTotals } = require('../../utils/pricing');

const toIsoString = (value) => {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value ? String(value) : null;
};

const presentCartItem = (row) => {
  const quantity = Number(row.quantity);
  const stockQuantity = Number(row.stock_quantity);
  const pricePaise = Number(row.price_paise);
  const inStock = row.product_status === 'active' && stockQuantity > 0;

  return {
    id: row.id,
    productId: row.product_id,
    slug: row.product_slug,
    title: row.product_title,
    brand: row.product_brand,
    imageUrl: row.primary_image_key ? getPublicUrl(row.primary_image_key) : null,
    pricePaise,
    currency: row.currency,
    quantity,
    lineTotalPaise: pricePaise * quantity,
    stockQuantity,
    maxQuantity: Math.min(MAX_CART_QUANTITY, stockQuantity),
    inStock,
    available: inStock && quantity <= stockQuantity,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
};

const presentCart = (cart, itemRows) => {
  const items = itemRows.map(presentCartItem);
  const availableItems = items.filter((item) => item.available);
  const subtotalPaise = availableItems.reduce((total, item) => total + item.lineTotalPaise, 0);
  const itemCount = availableItems.reduce((total, item) => total + item.quantity, 0);
  const totals = calculateTotals(subtotalPaise);

  return {
    id: cart?.id || null,
    items,
    itemCount,
    hasUnavailable: items.some((item) => !item.available),
    ...totals,
    freeShippingRemainingPaise: Math.max(
      0,
      totals.freeShippingThresholdPaise - totals.subtotalPaise,
    ),
    updatedAt: toIsoString(cart?.updated_at),
  };
};

const emptyCart = () => presentCart(null, []);

module.exports = { presentCart, presentCartItem, emptyCart };
