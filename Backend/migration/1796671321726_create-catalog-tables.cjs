const up = (pgm) => {
  pgm.createTable('categories', {
    id: { type: 'uuid', primaryKey: true },
    parent_id: { type: 'uuid', references: 'categories', onDelete: 'SET NULL' },
    name: { type: 'varchar(160)', notNull: true },
    slug: { type: 'varchar(180)', notNull: true, unique: true },
    description: { type: 'text' },
    image_key: { type: 'varchar(500)' },
    position: { type: 'integer', notNull: true, default: 0 },
    is_active: { type: 'boolean', notNull: true, default: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createIndex('categories', ['position', 'name']);
  pgm.createIndex('categories', 'parent_id');

  pgm.createTable('products', {
    id: { type: 'uuid', primaryKey: true },
    category_id: {
      type: 'uuid',
      notNull: true,
      references: 'categories',
      onDelete: 'RESTRICT',
    },
    brand: { type: 'varchar(160)', notNull: true },
    title: { type: 'varchar(240)', notNull: true },
    slug: { type: 'varchar(260)', notNull: true, unique: true },
    description: { type: 'text', notNull: true },
    price_paise: { type: 'integer', notNull: true, check: 'price_paise >= 0' },
    compare_at_price_paise: {
      type: 'integer',
      check: 'compare_at_price_paise IS NULL OR compare_at_price_paise > price_paise',
    },
    currency: { type: 'char(3)', notNull: true, default: 'INR' },
    stock_quantity: { type: 'integer', notNull: true, default: 0, check: 'stock_quantity >= 0' },
    status: {
      type: 'varchar(20)',
      notNull: true,
      default: 'active',
      check: "status IN ('draft', 'active', 'archived')",
    },
    is_featured: { type: 'boolean', notNull: true, default: false },
    attributes: {
      type: 'jsonb',
      notNull: true,
      default: pgm.func(`'{}'::jsonb`),
      check: "jsonb_typeof(attributes) = 'object'",
    },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createIndex('products', ['category_id', 'status']);
  pgm.createIndex('products', ['status', 'created_at']);
  pgm.createIndex('products', ['is_featured', 'created_at']);
  pgm.createIndex('products', 'price_paise');

  pgm.createTable('product_images', {
    id: { type: 'uuid', primaryKey: true },
    product_id: {
      type: 'uuid',
      notNull: true,
      references: 'products',
      onDelete: 'CASCADE',
    },
    storage_key: { type: 'varchar(500)', notNull: true },
    alt_text: { type: 'varchar(240)', notNull: true },
    position: { type: 'integer', notNull: true, default: 0 },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.addConstraint('product_images', 'product_images_product_position_unique', {
    unique: ['product_id', 'position'],
  });
  pgm.createIndex('product_images', 'product_id');
};

const down = (pgm) => {
  pgm.dropTable('product_images');
  pgm.dropTable('products');
  pgm.dropTable('categories');
};

module.exports = {
  up,
  down,
};
