const config = require('../src/config/env');
const { pool, withTransaction } = require('../src/config/db');
const { newId } = require('../src/utils/id');
const { hashPassword } = require('../src/utils/password');
const { users } = require('../seed/users');

const main = async () => {
  if (config.isProduction) {
    throw new Error('Refusing to seed identity data in production');
  }

  const passwordHash = await hashPassword(config.seedPassword);

  await withTransaction(async (client) => {
    for (const user of users) {
      const userResult = await client.query(
        `INSERT INTO users (id, email, password_hash, full_name, phone, role, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (email) DO UPDATE
         SET password_hash = EXCLUDED.password_hash,
             full_name = EXCLUDED.full_name,
             phone = EXCLUDED.phone,
             role = EXCLUDED.role,
             status = EXCLUDED.status,
             updated_at = now()
         RETURNING id`,
        [
          newId(),
          user.email,
          passwordHash,
          user.fullName,
          user.phone,
          user.role,
          user.status,
        ],
      );
      const userId = userResult.rows[0].id;

      if (!user.store) {
        await client.query('DELETE FROM seller_profiles WHERE user_id = $1', [userId]);
      } else {
        await client.query(
          `INSERT INTO seller_profiles (
             id, user_id, store_name, store_slug, description, status,
             rejection_reason, approved_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (user_id) DO UPDATE
           SET store_name = EXCLUDED.store_name,
               store_slug = EXCLUDED.store_slug,
               description = EXCLUDED.description,
               status = EXCLUDED.status,
               rejection_reason = EXCLUDED.rejection_reason,
               approved_at = EXCLUDED.approved_at,
               updated_at = now()`,
          [
            newId(),
            userId,
            user.store.storeName,
            user.store.storeSlug,
            user.store.description,
            user.store.status,
            user.store.rejectionReason ?? null,
            user.store.approved ? new Date() : null,
          ],
        );
      }

      if (user.address) {
        await client.query('DELETE FROM addresses WHERE user_id = $1', [userId]);
        await client.query(
          `INSERT INTO addresses (
             id, user_id, label, full_name, phone, line1, line2, city, state,
             postal_code, country, is_default
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            newId(),
            userId,
            user.address.label,
            user.address.fullName,
            user.address.phone,
            user.address.line1,
            user.address.line2,
            user.address.city,
            user.address.state,
            user.address.postalCode,
            user.address.country,
            user.address.isDefault,
          ],
        );
      }
    }
  });

  console.log(`Seeded ${users.length} identity users`);
  console.log(`Dev password: ${config.seedPassword}`);
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
