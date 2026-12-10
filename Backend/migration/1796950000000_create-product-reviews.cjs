const REVIEW_STATUSES = ['published', 'hidden'];

const statusCheck = (column, values) =>
  `${column} IN (${values.map((value) => `'${value}'`).join(', ')})`;

const up = (pgm) => {
  pgm.createTable('product_reviews', {
    id: { type: 'uuid', primaryKey: true },
    product_id: {
      type: 'uuid',
      notNull: true,
      references: 'products',
      onDelete: 'CASCADE',
    },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users',
      onDelete: 'CASCADE',
    },
    order_item_id: {
      type: 'uuid',
      references: 'order_items',
      onDelete: 'SET NULL',
    },
    rating: { type: 'integer', notNull: true, check: 'rating BETWEEN 1 AND 5' },
    title: { type: 'varchar(160)' },
    body: { type: 'text', notNull: true },
    status: {
      type: 'varchar(20)',
      notNull: true,
      default: 'published',
      check: statusCheck('status', REVIEW_STATUSES),
    },
    seller_reply: { type: 'text' },
    seller_replied_at: { type: 'timestamptz' },
    seller_replied_by: { type: 'uuid', references: 'users', onDelete: 'SET NULL' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.addConstraint('product_reviews', 'product_reviews_product_user_unique', {
    unique: ['product_id', 'user_id'],
  });
  pgm.createIndex('product_reviews', ['product_id', 'status', 'created_at'], {
    name: 'product_reviews_product_status_idx',
  });
  pgm.createIndex('product_reviews', ['user_id', 'created_at']);

  pgm.createTable('review_votes', {
    id: { type: 'uuid', primaryKey: true },
    review_id: {
      type: 'uuid',
      notNull: true,
      references: 'product_reviews',
      onDelete: 'CASCADE',
    },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users',
      onDelete: 'CASCADE',
    },
    vote: { type: 'smallint', notNull: true, check: 'vote IN (-1, 1)' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.addConstraint('review_votes', 'review_votes_review_user_unique', {
    unique: ['review_id', 'user_id'],
  });
  pgm.createIndex('review_votes', 'review_id');
};

const down = (pgm) => {
  pgm.dropTable('review_votes');
  pgm.dropTable('product_reviews');
};

module.exports = { up, down };
