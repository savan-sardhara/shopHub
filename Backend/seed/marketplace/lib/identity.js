const { newId } = require('../../../src/utils/id');
const { daysAgo } = require('./dates');
const { bulkInsert } = require('./db');
const config = require('../config');
const sellers = require('../data/sellers');
const customers = require('../data/customers');

const seedIdentities = async ({ client, passwordHash, now }) => {
  const adminId = newId();
  const admin = {
    id: adminId,
    email: config.admin.email,
    password_hash: passwordHash,
    full_name: config.admin.fullName,
    phone: config.admin.phone,
    role: 'admin',
    status: 'active',
    email_verified_at: daysAgo(780, now),
    last_login_at: daysAgo(0, now),
    created_at: daysAgo(820, now),
    updated_at: daysAgo(0, now),
  };

  const sellerRecords = sellers.map((seller) => ({
    ...seller,
    id: newId(),
    storeId: newId(),
    ownsCategorySlug: seller.categories[0],
    role: 'seller',
    status: 'active',
  }));

  const customerRecords = customers.map((customer) => ({
    ...customer,
    id: newId(),
    role: 'customer',
    status: 'active',
  }));

  const users = [
    admin,
    ...sellerRecords.map((seller) => ({
      id: seller.id,
      email: seller.email,
      password_hash: passwordHash,
      full_name: seller.fullName,
      phone: seller.phone,
      role: 'seller',
      status: 'active',
      email_verified_at: daysAgo(seller.joinedDaysAgo - 2, now),
      last_login_at: daysAgo(seller.lastLoginDaysAgo, now),
      created_at: daysAgo(seller.joinedDaysAgo, now),
      updated_at: daysAgo(0, now),
    })),
    ...customerRecords.map((customer) => ({
      id: customer.id,
      email: customer.email,
      password_hash: passwordHash,
      full_name: customer.fullName,
      phone: customer.phone,
      role: 'customer',
      status: 'active',
      email_verified_at: daysAgo(customer.joinedDaysAgo - 2, now),
      last_login_at: daysAgo(customer.lastLoginDaysAgo, now),
      created_at: daysAgo(customer.joinedDaysAgo, now),
      updated_at: daysAgo(0, now),
    })),
  ];

  await bulkInsert(
    client,
    'users',
    [
      'id',
      'email',
      'password_hash',
      'full_name',
      'phone',
      'role',
      'status',
      'email_verified_at',
      'last_login_at',
      'created_at',
      'updated_at',
    ],
    users,
  );

  await bulkInsert(
    client,
    'seller_profiles',
    [
      'id',
      'user_id',
      'store_name',
      'store_slug',
      'description',
      'status',
      'rejection_reason',
      'approved_at',
      'support_email',
      'support_phone',
      'order_processing_days',
      'return_window_days',
      'shipping_policy',
      'return_policy',
      'notify_new_orders',
      'notify_low_stock',
      'created_at',
      'updated_at',
    ],
    sellerRecords.map((seller) => ({
      id: seller.storeId,
      user_id: seller.id,
      store_name: seller.storeName,
      store_slug: seller.storeSlug,
      description: seller.description,
      status: 'approved',
      rejection_reason: null,
      approved_at: daysAgo(Math.max(1, seller.joinedDaysAgo - 10), now),
      support_email: seller.supportEmail,
      support_phone: seller.supportPhone,
      order_processing_days: seller.orderProcessingDays,
      return_window_days: seller.returnWindowDays,
      shipping_policy: seller.shippingPolicy,
      return_policy: seller.returnPolicy,
      notify_new_orders: true,
      notify_low_stock: true,
      created_at: daysAgo(seller.joinedDaysAgo, now),
      updated_at: daysAgo(0, now),
    })),
  );

  const addresses = [];
  for (const customer of customerRecords) {
    customer.addresses.forEach((address, index) => {
      addresses.push({
        id: newId(),
        user_id: customer.id,
        label: address.label,
        full_name: customer.fullName,
        phone: customer.phone,
        line1: address.line1,
        line2: address.line2 || null,
        city: address.city,
        state: address.state,
        postal_code: address.postalCode,
        country: 'IN',
        is_default: index === 0,
        created_at: daysAgo(Math.max(1, customer.joinedDaysAgo - index - 1), now),
        updated_at: daysAgo(0, now),
      });
    });
  }

  await bulkInsert(
    client,
    'addresses',
    [
      'id',
      'user_id',
      'label',
      'full_name',
      'phone',
      'line1',
      'line2',
      'city',
      'state',
      'postal_code',
      'country',
      'is_default',
      'created_at',
      'updated_at',
    ],
    addresses,
  );

  return {
    admin,
    sellers: sellerRecords,
    customers: customerRecords,
    addresses,
    addressByCustomer: new Map(
      customerRecords.map((customer) => [
        customer.id,
        addresses.filter((address) => address.user_id === customer.id),
      ]),
    ),
  };
};

module.exports = { seedIdentities };
