const RETURN_STATUSES = ['requested', 'approved', 'rejected', 'refunded'];

const statusCheck = (column, values) =>
  `${column} IN (${values.map((value) => `'${value}'`).join(', ')})`;

const up = (pgm) => {
  pgm.createTable('return_requests', {
    id: { type: 'uuid', primaryKey: true },
    return_number: { type: 'varchar(24)', notNull: true, unique: true },
    order_id: {
      type: 'uuid',
      notNull: true,
      references: 'orders',
      onDelete: 'CASCADE',
    },
    order_item_id: {
      type: 'uuid',
      notNull: true,
      unique: true,
      references: 'order_items',
      onDelete: 'CASCADE',
    },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users',
      onDelete: 'RESTRICT',
    },
    seller_id: { type: 'uuid', references: 'seller_profiles', onDelete: 'SET NULL' },
    product_id: {
      type: 'uuid',
      notNull: true,
      references: 'products',
      onDelete: 'RESTRICT',
    },
    quantity: { type: 'integer', notNull: true, check: 'quantity > 0' },
    reason: { type: 'varchar(160)', notNull: true },
    comment: { type: 'varchar(1000)' },
    status: {
      type: 'varchar(20)',
      notNull: true,
      default: 'requested',
      check: statusCheck('status', RETURN_STATUSES),
    },
    resolution_note: { type: 'varchar(500)' },
    refund_amount_paise: { type: 'integer', notNull: true, check: 'refund_amount_paise >= 0' },
    refund_id: { type: 'uuid', references: 'refunds', onDelete: 'SET NULL' },
    reviewed_at: { type: 'timestamptz' },
    refunded_at: { type: 'timestamptz' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createIndex('return_requests', ['seller_id', 'status', 'created_at'], {
    name: 'return_requests_seller_status_idx',
  });
  pgm.createIndex('return_requests', ['user_id', 'created_at']);
  pgm.createIndex('return_requests', ['order_id', 'created_at']);
  pgm.createIndex('return_requests', ['status', 'created_at']);
};

const down = (pgm) => {
  pgm.dropTable('return_requests');
};

module.exports = { up, down };
