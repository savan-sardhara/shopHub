const ORDER_STATUSES = ['placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];
const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded'];

const statusCheck = (column, values) =>
  `${column} IN (${values.map((value) => `'${value}'`).join(', ')})`;

const up = (pgm) => {
  pgm.createTable('carts', {
    id: { type: 'uuid', primaryKey: true },
    user_id: { type: 'uuid', references: 'users', onDelete: 'CASCADE', unique: true },
    guest_token_hash: { type: 'char(64)', unique: true },
    expires_at: { type: 'timestamptz' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.addConstraint('carts', 'carts_exactly_one_owner', {
    check:
      '((user_id IS NOT NULL AND guest_token_hash IS NULL) OR ' +
      '(user_id IS NULL AND guest_token_hash IS NOT NULL))',
  });
  pgm.createIndex('carts', 'expires_at');

  pgm.createTable('cart_items', {
    id: { type: 'uuid', primaryKey: true },
    cart_id: { type: 'uuid', notNull: true, references: 'carts', onDelete: 'CASCADE' },
    product_id: { type: 'uuid', notNull: true, references: 'products', onDelete: 'RESTRICT' },
    quantity: { type: 'integer', notNull: true, check: 'quantity BETWEEN 1 AND 10' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.addConstraint('cart_items', 'cart_items_cart_product_unique', {
    unique: ['cart_id', 'product_id'],
  });
  pgm.createIndex('cart_items', 'product_id');

  pgm.createTable('orders', {
    id: { type: 'uuid', primaryKey: true },
    order_number: { type: 'varchar(24)', notNull: true, unique: true },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'RESTRICT' },
    status: {
      type: 'varchar(20)',
      notNull: true,
      default: 'placed',
      check: statusCheck('status', ORDER_STATUSES),
    },
    payment_status: {
      type: 'varchar(20)',
      notNull: true,
      default: 'pending',
      check: statusCheck('payment_status', PAYMENT_STATUSES),
    },
    currency: { type: 'char(3)', notNull: true, default: 'INR' },
    subtotal_paise: { type: 'integer', notNull: true, check: 'subtotal_paise >= 0' },
    shipping_paise: { type: 'integer', notNull: true, default: 0, check: 'shipping_paise >= 0' },
    total_paise: { type: 'integer', notNull: true, check: 'total_paise >= 0' },
    item_count: { type: 'integer', notNull: true, check: 'item_count > 0' },
    shipping_address: {
      type: 'jsonb',
      notNull: true,
      check: "jsonb_typeof(shipping_address) = 'object'",
    },
    placed_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.addConstraint('orders', 'orders_total_matches_lines', {
    check: 'total_paise = subtotal_paise + shipping_paise',
  });
  pgm.createIndex('orders', ['user_id', 'placed_at']);
  pgm.createIndex('orders', ['status', 'placed_at']);

  pgm.createTable('order_items', {
    id: { type: 'uuid', primaryKey: true },
    order_id: { type: 'uuid', notNull: true, references: 'orders', onDelete: 'CASCADE' },
    product_id: { type: 'uuid', notNull: true, references: 'products', onDelete: 'RESTRICT' },
    product_slug: { type: 'varchar(260)', notNull: true },
    title: { type: 'varchar(240)', notNull: true },
    brand: { type: 'varchar(160)', notNull: true },
    image_key: { type: 'varchar(500)' },
    unit_price_paise: { type: 'integer', notNull: true, check: 'unit_price_paise >= 0' },
    quantity: { type: 'integer', notNull: true, check: 'quantity > 0' },
    line_total_paise: { type: 'integer', notNull: true, check: 'line_total_paise >= 0' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.addConstraint('order_items', 'order_items_line_total_matches_quantity', {
    check: 'line_total_paise = unit_price_paise * quantity',
  });
  pgm.createIndex('order_items', 'order_id');
  pgm.createIndex('order_items', 'product_id');

  pgm.createTable('order_status_history', {
    id: { type: 'uuid', primaryKey: true },
    order_id: { type: 'uuid', notNull: true, references: 'orders', onDelete: 'CASCADE' },
    from_status: { type: 'varchar(20)', check: statusCheck('from_status', ORDER_STATUSES) },
    to_status: { type: 'varchar(20)', notNull: true, check: statusCheck('to_status', ORDER_STATUSES) },
    note: { type: 'varchar(500)' },
    created_by: { type: 'uuid', references: 'users', onDelete: 'SET NULL' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createIndex('order_status_history', ['order_id', 'created_at']);
};

const down = (pgm) => {
  pgm.dropTable('order_status_history');
  pgm.dropTable('order_items');
  pgm.dropTable('orders');
  pgm.dropTable('cart_items');
  pgm.dropTable('carts');
};

module.exports = { up, down };
