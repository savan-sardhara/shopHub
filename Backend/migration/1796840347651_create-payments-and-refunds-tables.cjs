const ORDER_STATUSES = [
  'pending_payment',
  'placed',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
];
const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded'];
const PAYMENT_ATTEMPT_STATUSES = [
  'created',
  'authorized',
  'captured',
  'failed',
  'expired',
  'refunded',
];
const REFUND_STATUSES = ['pending', 'processed', 'failed'];

const statusCheck = (column, values) =>
  `${column} IN (${values.map((value) => `'${value}'`).join(', ')})`;

const up = (pgm) => {
  pgm.dropConstraint('orders', 'orders_status_check');
  pgm.addConstraint('orders', 'orders_status_check', {
    check: statusCheck('status', ORDER_STATUSES),
  });

  pgm.dropConstraint('order_status_history', 'order_status_history_from_status_check');
  pgm.addConstraint('order_status_history', 'order_status_history_from_status_check', {
    check: statusCheck('from_status', ORDER_STATUSES),
  });

  pgm.dropConstraint('order_status_history', 'order_status_history_to_status_check');
  pgm.addConstraint('order_status_history', 'order_status_history_to_status_check', {
    check: statusCheck('to_status', ORDER_STATUSES),
  });

  pgm.addColumns('orders', {
    cart_id: { type: 'uuid', references: 'carts', onDelete: 'SET NULL' },
    payment_expires_at: { type: 'timestamptz' },
  });

  pgm.createIndex('orders', ['status', 'payment_status', 'payment_expires_at'], {
    name: 'orders_payment_expiry_idx',
  });

  pgm.createTable('payments', {
    id: { type: 'uuid', primaryKey: true },
    order_id: { type: 'uuid', notNull: true, references: 'orders', onDelete: 'CASCADE' },
    provider: { type: 'varchar(20)', notNull: true, default: 'razorpay' },
    provider_order_id: { type: 'varchar(100)', notNull: true, unique: true },
    provider_payment_id: { type: 'varchar(100)', unique: true },
    amount_paise: { type: 'integer', notNull: true, check: 'amount_paise >= 100' },
    currency: { type: 'char(3)', notNull: true, default: 'INR' },
    status: {
      type: 'varchar(20)',
      notNull: true,
      default: 'created',
      check: statusCheck('status', PAYMENT_ATTEMPT_STATUSES),
    },
    method: { type: 'varchar(40)' },
    failure_code: { type: 'varchar(100)' },
    failure_description: { type: 'text' },
    captured_at: { type: 'timestamptz' },
    expires_at: { type: 'timestamptz' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createIndex('payments', ['order_id', 'created_at']);
  pgm.createIndex('payments', ['status', 'expires_at']);

  pgm.createTable('refunds', {
    id: { type: 'uuid', primaryKey: true },
    payment_id: { type: 'uuid', notNull: true, references: 'payments', onDelete: 'CASCADE' },
    provider_refund_id: { type: 'varchar(100)', notNull: true, unique: true },
    amount_paise: { type: 'integer', notNull: true, check: 'amount_paise >= 100' },
    status: {
      type: 'varchar(20)',
      notNull: true,
      default: 'pending',
      check: statusCheck('status', REFUND_STATUSES),
    },
    reason: { type: 'varchar(500)' },
    created_by: { type: 'uuid', references: 'users', onDelete: 'SET NULL' },
    processed_at: { type: 'timestamptz' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createIndex('refunds', ['payment_id', 'created_at']);

  pgm.createTable('payment_webhook_events', {
    id: { type: 'uuid', primaryKey: true },
    event_id: { type: 'varchar(120)', notNull: true, unique: true },
    event_type: { type: 'varchar(100)', notNull: true },
    payload: { type: 'jsonb', notNull: true },
    processed_at: { type: 'timestamptz' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createIndex('payment_webhook_events', ['event_type', 'created_at']);
};

const down = (pgm) => {
  pgm.dropTable('payment_webhook_events');
  pgm.dropTable('refunds');
  pgm.dropTable('payments');

  pgm.dropIndex('orders', ['status', 'payment_status', 'payment_expires_at'], {
    name: 'orders_payment_expiry_idx',
  });
  pgm.dropColumns('orders', ['cart_id', 'payment_expires_at']);

  pgm.dropConstraint('order_status_history', 'order_status_history_from_status_check');
  pgm.addConstraint('order_status_history', 'order_status_history_from_status_check', {
    check: statusCheck('from_status', ORDER_STATUSES.slice(1)),
  });

  pgm.dropConstraint('order_status_history', 'order_status_history_to_status_check');
  pgm.addConstraint('order_status_history', 'order_status_history_to_status_check', {
    check: statusCheck('to_status', ORDER_STATUSES.slice(1)),
  });

  pgm.dropConstraint('orders', 'orders_status_check');
  pgm.addConstraint('orders', 'orders_status_check', {
    check: statusCheck('status', ORDER_STATUSES.slice(1)),
  });
};

module.exports = { up, down };
