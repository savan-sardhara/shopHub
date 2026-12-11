const config = require('../src/config/env');
const { pool } = require('../src/config/db');
const { newId } = require('../src/utils/id');
const { hashPassword } = require('../src/utils/password');
const usersModel = require('../src/modules/users/model');
const authService = require('../src/modules/auth/service');
const queue = require('../src/infra/queue');
const mailboxUsers = require('../seed/mailbox/users');

const seedMailboxUsers = async () => {
  const passwordHash = await hashPassword(config.seedPassword);
  const results = [];

  for (const entry of mailboxUsers) {
    let user = await usersModel.findUserByEmail(entry.email);

    if (user) {
      await usersModel.updateUser(user.id, {
        fullName: entry.fullName,
        phone: entry.phone,
      });
      await usersModel.updatePassword(user.id, passwordHash);
    } else {
      user = await usersModel.createUser({
        id: newId(),
        email: entry.email,
        passwordHash,
        fullName: entry.fullName,
        phone: entry.phone,
      });
    }

    const addressCount = await usersModel.countAddresses(user.id);
    if (addressCount === 0) {
      await usersModel.createAddress({
        id: newId(),
        userId: user.id,
        label: entry.address.label,
        fullName: entry.fullName,
        phone: entry.phone,
        line1: entry.address.line1,
        line2: entry.address.line2 || null,
        city: entry.address.city,
        state: entry.address.state,
        postalCode: entry.address.postalCode,
        country: 'IN',
        isDefault: true,
      });
    }

    const fresh = await usersModel.findUserByEmail(entry.email);
    let mail = 'already verified';
    if (!fresh.email_verified_at) {
      await authService.resendVerification(fresh.email);
      mail = 'verification queued';
    }

    results.push({ email: fresh.email, name: fresh.full_name, mail });
  }

  return results;
};

seedMailboxUsers()
  .then(async (results) => {
    console.table(results);
    console.log(`Seed password: ${config.seedPassword}`);
    await queue.close();
    await pool.end();
  })
  .catch(async (error) => {
    console.error('Mailbox seed failed', error);
    await queue.close().catch(() => {});
    await pool.end().catch(() => {});
    process.exitCode = 1;
  });
