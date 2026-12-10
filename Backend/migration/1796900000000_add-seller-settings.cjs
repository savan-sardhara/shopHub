const up = (pgm) => {
  pgm.addColumns('seller_profiles', {
    support_email: { type: 'varchar(254)' },
    support_phone: { type: 'varchar(20)' },
    order_processing_days: {
      type: 'integer',
      notNull: true,
      default: 2,
      check: 'order_processing_days BETWEEN 1 AND 14',
    },
    return_window_days: {
      type: 'integer',
      notNull: true,
      default: 7,
      check: 'return_window_days BETWEEN 0 AND 60',
    },
    shipping_policy: { type: 'text' },
    return_policy: { type: 'text' },
    notify_new_orders: { type: 'boolean', notNull: true, default: true },
    notify_low_stock: { type: 'boolean', notNull: true, default: true },
  });
};

const down = (pgm) => {
  pgm.dropColumns('seller_profiles', [
    'support_email',
    'support_phone',
    'order_processing_days',
    'return_window_days',
    'shipping_policy',
    'return_policy',
    'notify_new_orders',
    'notify_low_stock',
  ]);
};

module.exports = { up, down };
