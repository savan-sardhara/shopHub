const ApiError = require('../../utils/ApiError');
const { newId } = require('../../utils/id');
const { withTransaction } = require('../../config/db');
const usersModel = require('./model');
const sellerProfilesModel = require('../sellers/model');
const { presentSellerProfile } = require('../sellers/presenter');
const { presentUser, presentAddress } = require('./presenter');

const getProfile = async (userId, client = null) => {
  const user = await usersModel.findUserById(userId, client);
  if (!user) {
    throw ApiError.unauthorized('Account is no longer available');
  }

  const sellerProfile = await sellerProfilesModel.findByUserId(userId, client);

  return {
    ...presentUser(user),
    sellerProfile: sellerProfile ? presentSellerProfile(sellerProfile) : null,
  };
};

const updateProfile = async (userId, fields) => {
  if (fields.email) {
    const existing = await usersModel.findUserByEmail(fields.email);
    if (existing && existing.id !== userId) {
      throw ApiError.conflict('An account with this email already exists');
    }
  }

  const user = await usersModel.updateUser(userId, fields);
  if (!user) {
    throw ApiError.notFound('Account not found');
  }
  return getProfile(userId);
};

const listAddresses = async (userId) => {
  const rows = await usersModel.findAddresses(userId);
  return rows.map(presentAddress);
};

const getAddress = async (userId, addressId, client = null) => {
  const row = await usersModel.findAddressById(addressId, userId, client);
  if (!row) {
    throw ApiError.notFound('Delivery address not found');
  }
  return presentAddress(row);
};

const createAddress = async (userId, input) =>
  withTransaction(async (client) => {
    const count = await usersModel.countAddresses(userId, client);
    const isDefault = input.isDefault === true || count === 0;

    if (isDefault) {
      await usersModel.clearDefaultAddress(userId, null, client);
    }

    const row = await usersModel.createAddress(
      {
        id: newId(),
        userId,
        label: input.label || 'Home',
        fullName: input.fullName,
        phone: input.phone,
        line1: input.line1,
        line2: input.line2 ?? null,
        city: input.city,
        state: input.state,
        postalCode: input.postalCode,
        country: input.country || 'IN',
        isDefault,
      },
      client,
    );

    return presentAddress(row);
  });

const updateAddress = async (userId, addressId, fields) =>
  withTransaction(async (client) => {
    const existing = await usersModel.findAddressById(addressId, userId, client);
    if (!existing) {
      throw ApiError.notFound('Address not found');
    }

    if (fields.isDefault === true) {
      await usersModel.clearDefaultAddress(userId, addressId, client);
    }

    const row = await usersModel.updateAddress(addressId, userId, fields, client);
    return presentAddress(row);
  });

const deleteAddress = async (userId, addressId) =>
  withTransaction(async (client) => {
    const existing = await usersModel.findAddressById(addressId, userId, client);
    if (!existing) {
      throw ApiError.notFound('Address not found');
    }

    await usersModel.deleteAddress(addressId, userId, client);

    if (existing.is_default) {
      const remaining = await usersModel.findAddresses(userId, client);
      if (remaining[0]) {
        await usersModel.updateAddress(remaining[0].id, userId, { isDefault: true }, client);
      }
    }
  });

module.exports = {
  getProfile,
  updateProfile,
  listAddresses,
  getAddress,
  createAddress,
  updateAddress,
  deleteAddress,
};
