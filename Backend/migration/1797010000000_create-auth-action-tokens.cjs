const up = (pgm) => {
  pgm.createTable('auth_action_tokens', {
    id: { type: 'uuid', primaryKey: true },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users',
      onDelete: 'CASCADE',
    },
    type: {
      type: 'varchar(40)',
      notNull: true,
      check: "type IN ('email_verification', 'password_reset')",
    },
    token_hash: { type: 'char(64)', notNull: true, unique: true },
    expires_at: { type: 'timestamptz', notNull: true },
    consumed_at: { type: 'timestamptz' },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('now()'),
    },
  });

  pgm.createIndex('auth_action_tokens', ['user_id', 'type', 'created_at']);
  pgm.createIndex('auth_action_tokens', 'expires_at');
};

const down = (pgm) => {
  pgm.dropTable('auth_action_tokens');
};

module.exports = { up, down };
