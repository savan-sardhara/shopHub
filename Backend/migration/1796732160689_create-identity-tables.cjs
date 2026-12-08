const up = (pgm) => {
  pgm.createTable('users', {
    id: { type: 'uuid', primaryKey: true },
    email: {
      type: 'varchar(254)',
      notNull: true,
      unique: true,
      check: 'email = lower(email)',
    },
    password_hash: { type: 'varchar(255)', notNull: true },
    full_name: { type: 'varchar(160)', notNull: true },
    phone: { type: 'varchar(20)' },
    role: {
      type: 'varchar(20)',
      notNull: true,
      default: 'customer',
      check: "role IN ('customer', 'seller', 'admin')",
    },
    status: {
      type: 'varchar(20)',
      notNull: true,
      default: 'active',
      check: "status IN ('active', 'suspended')",
    },
    email_verified_at: { type: 'timestamptz' },
    last_login_at: { type: 'timestamptz' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createIndex('users', ['role', 'status']);
  pgm.createIndex('users', 'created_at');

  pgm.createTable('seller_profiles', {
    id: { type: 'uuid', primaryKey: true },
    user_id: {
      type: 'uuid',
      notNull: true,
      unique: true,
      references: 'users',
      onDelete: 'CASCADE',
    },
    store_name: { type: 'varchar(160)', notNull: true },
    store_slug: { type: 'varchar(180)', notNull: true, unique: true },
    description: { type: 'text' },
    status: {
      type: 'varchar(20)',
      notNull: true,
      default: 'pending',
      check: "status IN ('pending', 'approved', 'rejected', 'suspended')",
    },
    rejection_reason: { type: 'varchar(500)' },
    approved_at: { type: 'timestamptz' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createIndex('seller_profiles', ['status', 'created_at']);
  pgm.createIndex('seller_profiles', 'store_slug');

  pgm.createTable('addresses', {
    id: { type: 'uuid', primaryKey: true },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users',
      onDelete: 'CASCADE',
    },
    label: { type: 'varchar(40)', notNull: true, default: 'Home' },
    full_name: { type: 'varchar(160)', notNull: true },
    phone: { type: 'varchar(20)', notNull: true },
    line1: { type: 'varchar(240)', notNull: true },
    line2: { type: 'varchar(240)' },
    city: { type: 'varchar(120)', notNull: true },
    state: { type: 'varchar(120)', notNull: true },
    postal_code: { type: 'varchar(10)', notNull: true },
    country: { type: 'char(2)', notNull: true, default: 'IN' },
    is_default: { type: 'boolean', notNull: true, default: false },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createIndex('addresses', ['user_id', 'created_at']);
  pgm.createIndex('addresses', ['user_id'], {
    name: 'addresses_one_default_per_user',
    unique: true,
    where: 'is_default = true',
  });

  pgm.createTable('refresh_tokens', {
    id: { type: 'uuid', primaryKey: true },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users',
      onDelete: 'CASCADE',
    },
    token_hash: { type: 'char(64)', notNull: true, unique: true },
    user_agent: { type: 'varchar(300)' },
    ip_address: { type: 'varchar(45)' },
    expires_at: { type: 'timestamptz', notNull: true },
    revoked_at: { type: 'timestamptz' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createIndex('refresh_tokens', ['user_id', 'created_at']);
  pgm.createIndex('refresh_tokens', 'expires_at');
};

const down = (pgm) => {
  pgm.dropTable('refresh_tokens');
  pgm.dropTable('addresses');
  pgm.dropTable('seller_profiles');
  pgm.dropTable('users');
};

module.exports = { up, down };
