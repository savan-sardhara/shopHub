const up = (pgm) => {
  pgm.addColumn("categories", {
    image_url: { type: "varchar(500)" },
  });

  pgm.createTable("homepage_settings", {
    id: {
      type: "boolean",
      primaryKey: true,
      default: true,
      check: "id = true",
    },
    config: {
      type: "jsonb",
      notNull: true,
      default: pgm.func(`'{}'::jsonb`),
      check: "jsonb_typeof(config) = 'object'",
    },
    updated_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });

  pgm.sql(`
    INSERT INTO homepage_settings (id, config)
    VALUES (true, '{}'::jsonb)
    ON CONFLICT (id) DO NOTHING
  `);
};

const down = (pgm) => {
  pgm.dropTable("homepage_settings");
  pgm.dropColumn("categories", "image_url");
};

module.exports = { up, down };
