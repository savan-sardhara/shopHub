const NOTIFICATION_KINDS = ['orders', 'reviews', 'returns'];

const up = (pgm) => {
  pgm.createTable('seller_notification_views', {
    seller_id: {
      type: 'uuid',
      notNull: true,
      references: 'seller_profiles',
      onDelete: 'CASCADE',
    },
    kind: {
      type: 'varchar(20)',
      notNull: true,
      check: `kind IN (${NOTIFICATION_KINDS.map((kind) => `'${kind}'`).join(', ')})`,
    },
    last_seen_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.addConstraint('seller_notification_views', 'seller_notification_views_pkey', {
    primaryKey: ['seller_id', 'kind'],
  });
};

const down = (pgm) => {
  pgm.dropTable('seller_notification_views');
};

module.exports = { up, down };
