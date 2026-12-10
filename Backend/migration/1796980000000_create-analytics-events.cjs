const EVENT_TYPES = ['page_view', 'login', 'register'];

const up = (pgm) => {
  pgm.createTable('analytics_events', {
    id: { type: 'uuid', primaryKey: true },
    event_type: {
      type: 'varchar(20)',
      notNull: true,
      check: `event_type IN (${EVENT_TYPES.map((type) => `'${type}'`).join(', ')})`,
    },
    visitor_id: { type: 'uuid' },
    session_id: { type: 'uuid' },
    user_id: { type: 'uuid', references: 'users', onDelete: 'SET NULL' },
    path: { type: 'varchar(300)' },
    referrer: { type: 'varchar(300)' },
    occurred_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createIndex('analytics_events', 'occurred_at');
  pgm.createIndex('analytics_events', ['event_type', 'occurred_at']);
  pgm.createIndex('analytics_events', ['visitor_id', 'occurred_at']);
  pgm.createIndex('analytics_events', ['session_id', 'occurred_at']);
};

const down = (pgm) => {
  pgm.dropTable('analytics_events');
};

module.exports = { up, down };
