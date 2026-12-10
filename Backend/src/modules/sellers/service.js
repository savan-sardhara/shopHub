const ApiError = require('../../utils/ApiError');
const { newId } = require('../../utils/id');
const { slugify } = require('../../utils/slug');
const { withTransaction } = require('../../config/db');
const sellerProfilesModel = require('./model');
const usersModel = require('../users/model');
const { presentSellerProfile } = require('./presenter');
const { buildMeta } = require('../../utils/pagination');

const uniqueSlug = async (storeName, userId, client) => {
  const base = slugify(storeName) || `store-${userId.slice(0, 8)}`;
  const existing = await sellerProfilesModel.findBySlug(base, client);
  if (!existing || existing.user_id === userId) {
    return base;
  }

  for (let suffix = 2; suffix <= 25; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    const match = await sellerProfilesModel.findBySlug(candidate, client);
    if (!match) {
      return candidate;
    }
  }

  return `${base}-${userId.slice(0, 8)}`;
};

const requireApprovedSeller = async (userId, client = null) => {
  const seller = await sellerProfilesModel.findByUserId(userId, client);
  if (!seller) {
    throw ApiError.forbidden('A seller store is required');
  }
  if (seller.status !== 'approved') {
    throw ApiError.forbidden('Your store must be approved before using seller tools');
  }
  return seller;
};

const getMyProfile = async (userId) => {
  const row = await sellerProfilesModel.findByUserId(userId);
  if (!row) {
    throw ApiError.notFound('Seller application not found');
  }
  return presentSellerProfile(row);
};

const apply = async (userId, input) =>
  withTransaction(async (client) => {
    const user = await usersModel.findUserById(userId, client);
    if (!user) {
      throw ApiError.unauthorized('Account is no longer available');
    }
    if (user.role === 'admin') {
      throw ApiError.forbidden('Admin accounts cannot apply to sell');
    }

    const existing = await sellerProfilesModel.findByUserId(userId, client);
    if (existing && ['pending', 'approved'].includes(existing.status)) {
      throw ApiError.conflict('Your seller application is already in progress');
    }

    if (existing) {
      const storeSlug = await uniqueSlug(input.storeName, userId, client);
      const row = await sellerProfilesModel.updateProfile(
        userId,
        { storeName: input.storeName, description: input.description ?? null },
        client,
      );
      await client.query(
        `UPDATE seller_profiles
         SET store_slug = $2, status = 'pending', rejection_reason = NULL,
             approved_at = NULL, updated_at = now()
         WHERE user_id = $1`,
        [userId, storeSlug],
      );
      const refreshed = await sellerProfilesModel.findByUserId(userId, client);
      return presentSellerProfile(refreshed || row);
    }

    const storeSlug = await uniqueSlug(input.storeName, userId, client);
    const row = await sellerProfilesModel.createProfile(
      {
        id: newId(),
        userId,
        storeName: input.storeName,
        storeSlug,
        description: input.description ?? null,
        status: 'pending',
      },
      client,
    );

    return presentSellerProfile(row);
  });

const updateMyProfile = async (userId, fields) => {
  const existing = await sellerProfilesModel.findByUserId(userId);
  if (!existing) {
    throw ApiError.notFound('Seller application not found');
  }
  if (['rejected', 'suspended'].includes(existing.status)) {
    throw ApiError.badRequest('Re-submit your seller application to make changes');
  }

  const row = await sellerProfilesModel.updateProfile(userId, fields);
  return presentSellerProfile(row);
};

const listProfiles = async (filters) => {
  const offset = (filters.page - 1) * filters.limit;
  const { rows, total } = await sellerProfilesModel.listProfiles({
    status: filters.status,
    limit: filters.limit,
    offset,
  });

  return {
    items: rows.map((row) => presentSellerProfile(row, { includeUser: true })),
    meta: buildMeta({ page: filters.page, limit: filters.limit, total }),
  };
};

const moderate = async (sellerId, input) =>
  withTransaction(async (client) => {
    const existing = await sellerProfilesModel.findById(sellerId, client);
    if (!existing) {
      throw ApiError.notFound('Seller application not found');
    }

    const approved = input.status === 'approved';
    const row = await sellerProfilesModel.setStatus(
      sellerId,
      {
        status: input.status,
        rejectionReason: approved ? null : input.rejectionReason,
        approvedAt: approved ? new Date() : null,
      },
      client,
    );

    if (!approved) {
      await client.query(
        `UPDATE products
         SET status = 'archived', updated_at = now()
         WHERE seller_id = $1 AND status <> 'archived'`,
        [sellerId],
      );
    }

    const user = await usersModel.findUserById(existing.user_id, client);
    if (user) {
      if (approved && user.role === 'customer') {
        await usersModel.updateUser(existing.user_id, { role: 'seller' }, client);
      }
      if (!approved && user.role === 'seller') {
        await usersModel.updateUser(existing.user_id, { role: 'customer' }, client);
      }
    }

    return presentSellerProfile(row, { includeUser: true });
  });

module.exports = {
  requireApprovedSeller,
  getMyProfile,
  apply,
  updateMyProfile,
  listProfiles,
  moderate,
};
