const toIsoString = (value) => {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value ? String(value) : null;
};

const presentSellerProfile = (row, { includeUser = false } = {}) => {
  const profile = {
    id: row.id,
    storeName: row.store_name,
    storeSlug: row.store_slug,
    description: row.description || null,
    status: row.status,
    rejectionReason: row.rejection_reason || null,
    supportEmail: row.support_email || null,
    supportPhone: row.support_phone || null,
    orderProcessingDays: Number(row.order_processing_days ?? 2),
    returnWindowDays: Number(row.return_window_days ?? 7),
    shippingPolicy: row.shipping_policy || null,
    returnPolicy: row.return_policy || null,
    notifyNewOrders: row.notify_new_orders !== false,
    notifyLowStock: row.notify_low_stock !== false,
    approvedAt: toIsoString(row.approved_at),
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };

  if (includeUser) {
    profile.user = {
      id: row.user_id,
      email: row.user_email,
      fullName: row.user_full_name,
      status: row.user_status,
    };
  }

  return profile;
};

const presentSellerMessage = (row) => ({
  id: row.id,
  sellerId: row.seller_id,
  senderId: row.sender_id || null,
  senderRole: row.sender_role,
  senderName: row.sender_name || null,
  senderEmail: row.sender_email || null,
  body: row.body,
  createdAt: toIsoString(row.created_at),
});

module.exports = { presentSellerProfile, presentSellerMessage };
