const request = require('supertest');
const app = require('../app');
const { signAccessToken, signRefreshToken } = require('../src/utils/tokens');
const { hashPassword, verifyPassword } = require('../src/utils/password');
const { presentUser, presentAddress } = require('../src/modules/users/presenter');
const { presentSellerProfile, presentSellerMessage } = require('../src/modules/sellers/presenter');
const {
  registerBody,
  updateProfileBody,
  createAddressBody,
  updateAddressBody,
} = require('../src/modules/auth/validation');
const {
  moderateBody,
  listQuery,
  updateProfileBody: updateSellerProfileBody,
  sellerMessageBody,
} = require('../src/modules/sellers/validation');

const accessTokenFor = (role = 'customer') =>
  signAccessToken({ sub: 'user-123', role, email: 'user@example.com' });

describe('identity validation', () => {
  it('normalizes registration email and keeps optional fields', () => {
    const parsed = registerBody.parse({
      email: '  ASHA@Example.COM ',
      password: 'Password123!',
      fullName: ' Asha Verma ',
      phone: '+91 98000 00005',
    });

    expect(parsed.email).toBe('asha@example.com');
    expect(parsed.fullName).toBe('Asha Verma');
  });

  it('rejects short passwords', () => {
    const result = registerBody.safeParse({
      email: 'asha@example.com',
      password: 'short',
      fullName: 'Asha Verma',
    });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].path).toEqual(['password']);
  });

  it('normalizes email in profile updates', () => {
    const parsed = updateProfileBody.parse({ email: '  ASHA@Example.COM ' });
    expect(parsed.email).toBe('asha@example.com');
    expect(updateProfileBody.safeParse({ email: 'not-an-email' }).success).toBe(false);
    expect(updateProfileBody.safeParse({}).success).toBe(false);
  });

  it('validates Indian PIN codes', () => {
    const result = createAddressBody.safeParse({
      fullName: 'Asha Verma',
      phone: '+919800000005',
      line1: '14, Palm Grove Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '012345',
    });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].path).toEqual(['postalCode']);
  });

  it('requires at least one field on address updates', () => {
    const result = updateAddressBody.safeParse({});
    expect(result.success).toBe(false);
  });

  it('requires a reason when rejecting a seller', () => {
    const result = moderateBody.safeParse({ status: 'rejected' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].path).toEqual(['rejectionReason']);
  });

  it('defaults seller list pagination', () => {
    const parsed = listQuery.parse({});
    expect(parsed).toEqual({ page: 1, limit: 20 });
  });

  it('requires a non-empty approved-seller message', () => {
    expect(sellerMessageBody.safeParse({ body: '   ' }).success).toBe(false);
    expect(sellerMessageBody.parse({ body: 'Please update your return policy.' }).body).toBe(
      'Please update your return policy.',
    );
  });
});

describe('identity presenters', () => {
  it('does not expose password hashes', () => {
    const user = presentUser({
      id: 'user-1',
      email: 'asha@example.com',
      password_hash: 'secret',
      full_name: 'Asha Verma',
      phone: null,
      role: 'customer',
      status: 'active',
      email_verified_at: null,
      last_login_at: null,
      created_at: new Date('2026-01-01T00:00:00.000Z'),
    });

    expect(user).toEqual({
      id: 'user-1',
      email: 'asha@example.com',
      fullName: 'Asha Verma',
      phone: null,
      role: 'customer',
      status: 'active',
      emailVerifiedAt: null,
      lastLoginAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    expect(user).not.toHaveProperty('password_hash');
  });

  it('maps addresses to camelCase', () => {
    const address = presentAddress({
      id: 'address-1',
      label: 'Home',
      full_name: 'Asha Verma',
      phone: '+919800000005',
      line1: '14, Palm Grove Road',
      line2: null,
      city: 'Bengaluru',
      state: 'Karnataka',
      postal_code: '560038',
      country: 'IN',
      is_default: true,
      created_at: new Date('2026-01-01T00:00:00.000Z'),
      updated_at: new Date('2026-01-01T00:00:00.000Z'),
    });

    expect(address.isDefault).toBe(true);
    expect(address.postalCode).toBe('560038');
    expect(address.line2).toBeNull();
  });

  it('optionally includes seller account details', () => {
    const profile = presentSellerProfile(
      {
        id: 'seller-1',
        user_id: 'user-1',
        store_name: 'Mitti & Loom',
        store_slug: 'mitti-and-loom',
        description: null,
        status: 'approved',
        rejection_reason: null,
        approved_at: new Date('2026-01-01T00:00:00.000Z'),
        created_at: new Date('2026-01-01T00:00:00.000Z'),
        updated_at: new Date('2026-01-01T00:00:00.000Z'),
        user_email: 'seller@example.com',
        user_full_name: 'Meera Rao',
        user_status: 'active',
      },
      { includeUser: true },
    );

    expect(profile.storeSlug).toBe('mitti-and-loom');
    expect(profile.user.email).toBe('seller@example.com');
    expect(profile.approvedAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('maps seller messages with sender context', () => {
    const message = presentSellerMessage({
      id: 'message-1',
      seller_id: 'seller-1',
      sender_id: 'user-1',
      sender_role: 'admin',
      sender_name: 'ShopHub Admin',
      sender_email: 'admin@shophub.local',
      body: 'Please update your return policy.',
      created_at: new Date('2026-01-01T00:00:00.000Z'),
    });

    expect(message.senderRole).toBe('admin');
    expect(message.senderName).toBe('ShopHub Admin');
    expect(message.createdAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('maps seller settings with safe defaults', () => {
    const profile = presentSellerProfile({
      id: 'seller-1',
      store_name: 'Mitti & Loom',
      store_slug: 'mitti-and-loom',
      status: 'approved',
      created_at: new Date('2026-01-01T00:00:00.000Z'),
      updated_at: new Date('2026-01-01T00:00:00.000Z'),
    });

    expect(profile.supportEmail).toBeNull();
    expect(profile.orderProcessingDays).toBe(2);
    expect(profile.returnWindowDays).toBe(7);
    expect(profile.notifyNewOrders).toBe(true);
    expect(profile.notifyLowStock).toBe(true);
  });

  it('normalizes seller settings updates', () => {
    const parsed = updateSellerProfileBody.parse({
      supportEmail: '  HELP@Example.COM ',
      orderProcessingDays: '3',
      returnWindowDays: '0',
      notifyLowStock: false,
    });

    expect(parsed.supportEmail).toBe('help@example.com');
    expect(parsed.orderProcessingDays).toBe(3);
    expect(parsed.returnWindowDays).toBe(0);
    expect(parsed.notifyLowStock).toBe(false);
    expect(updateSellerProfileBody.safeParse({ orderProcessingDays: 21 }).success).toBe(false);
    expect(updateSellerProfileBody.parse({ shippingPolicy: '' }).shippingPolicy).toBeNull();
  });
});

describe('identity routes', () => {
  it('returns refresh failures without a database call', async () => {
    const response = await request(app).post('/api/v1/auth/refresh');
    expect(response.status).toBe(401);
    expect(response.body.error.details.code).toBe('invalid_refresh_token');
  });

  it('clears logout cookies even without a session', async () => {
    const response = await request(app).post('/api/v1/auth/logout');
    expect(response.status).toBe(200);
    expect(response.body.data.loggedOut).toBe(true);
  });

  it('validates registration bodies before touching the database', async () => {
    const response = await request(app).post('/api/v1/auth/register').send({
      email: 'not-an-email',
      password: 'short',
      fullName: 'A',
    });
    expect(response.status).toBe(400);
    expect(response.body.error.details.map((issue) => issue.path[1])).toEqual([
      'email',
      'password',
      'fullName',
    ]);
  });

  it('rejects a refresh token on protected routes', async () => {
    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('authorization', `Bearer ${signRefreshToken({ sub: 'user-1', jti: 'token-1' })}`);
    expect(response.status).toBe(401);
    expect(response.body.error.details.code).toBe('invalid_token');
  });

  it('validates address payloads for authenticated users', async () => {
    const response = await request(app)
      .post('/api/v1/users/me/addresses')
      .set('authorization', `Bearer ${accessTokenFor()}`)
      .send({ postalCode: 'nope' });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(['body', 'fullName']);
  });

  it('validates seller applications', async () => {
    const response = await request(app)
      .post('/api/v1/sellers/apply')
      .set('authorization', `Bearer ${accessTokenFor()}`)
      .send({ storeName: 'A' });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(['body', 'storeName']);
  });

  it('protects approved-seller message threads', async () => {
    const forbidden = await request(app)
      .post('/api/v1/admin/sellers/01975f6c-4444-7000-8000-000000000001/messages')
      .set('authorization', `Bearer ${accessTokenFor('customer')}`)
      .send({ body: 'Hello' });
    expect(forbidden.status).toBe(403);

    const invalid = await request(app)
      .post('/api/v1/admin/sellers/01975f6c-4444-7000-8000-000000000001/messages')
      .set('authorization', `Bearer ${accessTokenFor('admin')}`)
      .send({ body: ' ' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details[0].path).toEqual(['body', 'body']);
  });

  it('protects admin seller moderation', async () => {
    const forbidden = await request(app)
      .get('/api/v1/admin/sellers')
      .set('authorization', `Bearer ${accessTokenFor('customer')}`);
    expect(forbidden.status).toBe(403);

    const invalid = await request(app)
      .get('/api/v1/admin/sellers?status=unknown')
      .set('authorization', `Bearer ${accessTokenFor('admin')}`);
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details[0].path).toEqual(['query', 'status']);
  });
});

describe('password hashing', () => {
  it('verifies passwords without storing them in plain text', async () => {
    const hash = await hashPassword('Password123!');
    expect(hash).not.toBe('Password123!');
    expect(await verifyPassword('Password123!', hash)).toBe(true);
    expect(await verifyPassword('wrong-password', hash)).toBe(false);
  });
});
