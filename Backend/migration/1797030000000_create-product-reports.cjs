const up = (pgm) => {
  pgm.createTable('product_reports', {
    id: { type: 'uuid', primaryKey: true },
    product_id: {
      type: 'uuid',
      notNull: true,
      references: 'products',
      onDelete: 'CASCADE',
    },
    reporter_user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users',
      onDelete: 'CASCADE',
    },
    seller_id: {
      type: 'uuid',
      references: 'seller_profiles',
      onDelete: 'SET NULL',
    },
    reason: { type: 'varchar(40)', notNull: true, default: 'other' },
    details: { type: 'text', notNull: true },
    status: {
      type: 'varchar(20)',
      notNull: true,
      default: 'open',
      check: "status IN ('open', 'reviewing', 'resolved', 'dismissed')",
    },
    admin_note: { type: 'text' },
    resolved_at: { type: 'timestamptz' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createIndex('product_reports', ['status', 'created_at']);
  pgm.createIndex('product_reports', ['seller_id', 'status', 'created_at']);
  pgm.createIndex('product_reports', ['product_id', 'created_at']);
};

const down = (pgm) => {
  pgm.dropTable('product_reports');
};

module.exports = { up, down };
