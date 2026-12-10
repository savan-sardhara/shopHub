const { query } = require("../../config/db");

const getSettings = async () => {
  const result = await query(
    "SELECT config, updated_at FROM homepage_settings WHERE id = true",
  );
  return result.rows[0] || null;
};

const saveSettings = async (config) => {
  const result = await query(
    `INSERT INTO homepage_settings (id, config, updated_at)
     VALUES (true, $1, now())
     ON CONFLICT (id)
     DO UPDATE SET config = EXCLUDED.config, updated_at = now()
     RETURNING config, updated_at`,
    [config],
  );
  return result.rows[0];
};

module.exports = { getSettings, saveSettings };
