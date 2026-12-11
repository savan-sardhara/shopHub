const up = (pgm) => {
  pgm.createTable('seller_messages', {
    id: { type: 'uuid', primaryKey: true },
    seller_id: {
      type: 'uuid',
      notNull: true,
      references: 'seller_profiles',
      onDelete: 'CASCADE',
    },
    sender_id: {
      type: 'uuid',
      references: 'users',
      onDelete: 'SET NULL',
    },
    sender_role: {
      type: 'varchar(16)',
      notNull: true,
      check: "sender_role IN ('admin', 'seller')",
    },
    body: { type: 'text', notNull: true },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('now()'),
    },
  });

  pgm.createIndex('seller_messages', ['seller_id', 'created_at']);

  pgm.sql(`
    INSERT INTO seller_messages (id, seller_id, sender_id, sender_role, body, created_at)
    SELECT gen_random_uuid(), id, admin_note_by, 'admin', admin_note,
           COALESCE(admin_note_at, now())
    FROM seller_profiles
    WHERE status = 'approved'
      AND admin_note IS NOT NULL
      AND btrim(admin_note) <> ''
  `);

  pgm.dropColumns('seller_profiles', ['admin_note', 'admin_note_at', 'admin_note_by']);
};

const down = (pgm) => {
  pgm.addColumns('seller_profiles', {
    admin_note: { type: 'text' },
    admin_note_at: { type: 'timestamptz' },
    admin_note_by: {
      type: 'uuid',
      references: 'users',
      onDelete: 'SET NULL',
    },
  });

  pgm.sql(`
    UPDATE seller_profiles sp
    SET admin_note = latest.body,
        admin_note_at = latest.created_at,
        admin_note_by = latest.sender_id
    FROM (
      SELECT DISTINCT ON (seller_id) seller_id, body, created_at, sender_id
      FROM seller_messages
      WHERE sender_role = 'admin'
      ORDER BY seller_id, created_at DESC
    ) latest
    WHERE sp.id = latest.seller_id
  `);

  pgm.dropTable('seller_messages');
};

module.exports = { up, down };
