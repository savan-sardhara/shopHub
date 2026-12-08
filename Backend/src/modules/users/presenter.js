const toIsoString = (value) => {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value ? String(value) : null;
};

const presentUser = (row) => ({
  id: row.id,
  email: row.email,
  fullName: row.full_name,
  phone: row.phone || null,
  role: row.role,
  status: row.status,
  emailVerifiedAt: toIsoString(row.email_verified_at),
  lastLoginAt: toIsoString(row.last_login_at),
  createdAt: toIsoString(row.created_at),
});

const presentAddress = (row) => ({
  id: row.id,
  label: row.label,
  fullName: row.full_name,
  phone: row.phone,
  line1: row.line1,
  line2: row.line2 || null,
  city: row.city,
  state: row.state,
  postalCode: row.postal_code,
  country: row.country,
  isDefault: Boolean(row.is_default),
  createdAt: toIsoString(row.created_at),
  updatedAt: toIsoString(row.updated_at),
});

module.exports = { presentUser, presentAddress };
