const up = (pgm) => {
  pgm.addColumns('seller_profiles', {
    admin_note: { type: 'text' },
    admin_note_at: { type: 'timestamptz' },
    admin_note_by: {
      type: 'uuid',
      references: 'users',
      onDelete: 'SET NULL',
    },
  });
};

const down = (pgm) => {
  pgm.dropColumns('seller_profiles', ['admin_note', 'admin_note_at', 'admin_note_by']);
};

module.exports = { up, down };
