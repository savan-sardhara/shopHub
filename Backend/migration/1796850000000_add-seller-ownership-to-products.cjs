const up = (pgm) => {
  pgm.addColumns('products', {
    seller_id: {
      type: 'uuid',
      references: 'seller_profiles',
      onDelete: 'SET NULL',
    },
  });

  pgm.createIndex('products', ['seller_id', 'status', 'created_at']);
};

const down = (pgm) => {
  pgm.dropIndex('products', ['seller_id', 'status', 'created_at']);
  pgm.dropColumns('products', ['seller_id']);
};

module.exports = { up, down };
