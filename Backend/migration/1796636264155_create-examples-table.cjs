const up = (pgm) => {
  pgm.createTable('examples', {
    id: 'id',
    name: { type: 'varchar(255)', notNull: true },
    description: { type: 'text' },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('now()'),
    },
    updated_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('now()'),
    },
  });
};

const down = (pgm) => {
  pgm.dropTable('examples');
};

module.exports = { up, down };
