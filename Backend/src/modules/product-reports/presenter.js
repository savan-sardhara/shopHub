const { getPublicUrl } = require('../../infra/storage');

const toIsoString = (value) => {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value ? String(value) : null;
};

const presentReport = (row) => ({
  id: row.id,
  reason: row.reason,
  details: row.details,
  status: row.status,
  adminNote: row.admin_note || null,
  resolvedAt: toIsoString(row.resolved_at),
  createdAt: toIsoString(row.created_at),
  updatedAt: toIsoString(row.updated_at),
  product: {
    id: row.product_id,
    title: row.product_title,
    slug: row.product_slug,
    status: row.product_status,
    imageUrl: row.product_image_key ? getPublicUrl(row.product_image_key) : null,
  },
  seller: row.seller_id
    ? {
        id: row.seller_id,
        storeName: row.seller_store_name || null,
        storeSlug: row.seller_store_slug || null,
      }
    : null,
  reporter: {
    id: row.reporter_user_id,
    name: row.reporter_name || 'ShopHub customer',
    email: row.reporter_email || null,
  },
});

module.exports = { presentReport };
