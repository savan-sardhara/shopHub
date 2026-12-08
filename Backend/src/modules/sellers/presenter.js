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

module.exports = { presentSellerProfile };
