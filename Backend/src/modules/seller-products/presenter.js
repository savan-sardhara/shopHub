const { getPublicUrl } = require('../../infra/storage');

const toIsoString = (value) => {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value ? String(value) : null;
};

const toNumberOrNull = (value) => (value === null || value === undefined ? null : Number(value));

const presentSellerProductSummary = (row) => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  brand: row.brand,
  category: {
    id: row.category_id,
    name: row.category_name,
    slug: row.category_slug,
  },
  pricePaise: Number(row.price_paise),
  compareAtPricePaise: toNumberOrNull(row.compare_at_price_paise),
  currency: row.currency,
  stockQuantity: Number(row.stock_quantity),
  status: row.status,
  primaryImageUrl: row.primary_image_key ? getPublicUrl(row.primary_image_key) : null,
  createdAt: toIsoString(row.created_at),
  updatedAt: toIsoString(row.updated_at),
});

const presentSellerProductDetail = (row, imageRows) => ({
  ...presentSellerProductSummary(row),
  description: row.description,
  attributes: row.attributes || {},
  images: imageRows.map((image) => ({
    id: image.id,
    storageKey: image.storage_key,
    url: getPublicUrl(image.storage_key),
    alt: image.alt_text,
    position: Number(image.position),
  })),
});

const presentSellerProductStats = (row, lowStockThreshold, lowStockRows) => ({
  total: Number(row.total),
  active: Number(row.active),
  draft: Number(row.draft),
  archived: Number(row.archived),
  outOfStock: Number(row.out_of_stock),
  lowStock: Number(row.low_stock),
  activeStockUnits: Number(row.active_stock_units),
  lowStockThreshold,
  lowStockProducts: lowStockRows.map(presentSellerProductSummary),
});

module.exports = {
  presentSellerProductSummary,
  presentSellerProductDetail,
  presentSellerProductStats,
};
