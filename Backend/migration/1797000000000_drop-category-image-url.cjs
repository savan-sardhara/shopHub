const up = (pgm) => {
  pgm.dropColumn('categories', 'image_url');
};

const down = (pgm) => {
  pgm.addColumn('categories', {
    image_url: { type: 'varchar(500)' },
  });
};

module.exports = { up, down };
