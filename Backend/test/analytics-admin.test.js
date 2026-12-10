const request = require('supertest');
const app = require('../app');
const { signAccessToken } = require('../src/utils/tokens');
const { eventsBody } = require('../src/modules/analytics/validation');
const { dashboardQuery } = require('../src/modules/admin/validation');
const { homepageSchema } = require('../src/modules/homepage/validation');
const { defaultConfig } = require('../src/modules/homepage/service');

const accessTokenFor = (role = 'admin') =>
  signAccessToken({ sub: 'user-123', role, email: 'admin@example.com' });

describe('analytics validation', () => {
  it('accepts a small page-view batch', () => {
    expect(
      eventsBody.safeParse({
        events: [
          {
            visitorId: '01975f6c-4444-7000-8000-000000000001',
            sessionId: '01975f6c-4444-7000-8000-000000000002',
            path: '/shop',
          },
        ],
      }).success,
    ).toBe(true);
  });

  it('rejects malformed ids and oversized paths', () => {
    expect(
      eventsBody.safeParse({
        events: [
          {
            visitorId: 'not-a-uuid',
            sessionId: '01975f6c-4444-7000-8000-000000000002',
            path: '/shop',
          },
        ],
      }).success,
    ).toBe(false);

    expect(
      eventsBody.safeParse({
        events: [
          {
            visitorId: '01975f6c-4444-7000-8000-000000000001',
            sessionId: '01975f6c-4444-7000-8000-000000000002',
            path: `/${'a'.repeat(300)}`,
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('limits batches to twenty events', () => {
    const event = {
      visitorId: '01975f6c-4444-7000-8000-000000000001',
      sessionId: '01975f6c-4444-7000-8000-000000000002',
      path: '/shop',
    };
    expect(eventsBody.safeParse({ events: Array(21).fill(event) }).success).toBe(false);
  });
});

describe('admin dashboard validation', () => {
  it('defaults to thirty days and accepts supported ranges', () => {
    expect(dashboardQuery.parse({})).toEqual({ days: 30 });
    expect(dashboardQuery.parse({ days: '7' })).toEqual({ days: 7 });
    expect(dashboardQuery.parse({ days: '90' })).toEqual({ days: 90 });
  });

  it('rejects unsupported ranges', () => {
    expect(dashboardQuery.safeParse({ days: '14' }).success).toBe(false);
  });
});

describe('homepage validation', () => {
  it('accepts the default homepage configuration', () => {
    expect(homepageSchema.safeParse(defaultConfig()).success).toBe(true);
  });

  it('rejects duplicate sections and unsafe hero links', () => {
    const duplicate = defaultConfig();
    duplicate.sections[1] = { ...duplicate.sections[0] };
    expect(homepageSchema.safeParse(duplicate).success).toBe(false);

    const unsafe = defaultConfig();
    unsafe.hero.primaryHref = 'javascript:alert(1)';
    expect(homepageSchema.safeParse(unsafe).success).toBe(false);

    const wrongImage = defaultConfig();
    wrongImage.hero.imageKey = 'categories/not-a-hero.jpg';
    expect(homepageSchema.safeParse(wrongImage).success).toBe(false);
  });
});

describe('analytics and admin routes', () => {
  it('validates analytics payloads before touching the database', async () => {
    const response = await request(app)
      .post('/api/v1/analytics/events')
      .send({ events: [{ visitorId: 'bad', sessionId: 'bad', path: '' }] });
    expect(response.status).toBe(400);
  });

  it('guards the admin dashboard', async () => {
    const anonymous = await request(app).get('/api/v1/admin/dashboard');
    expect(anonymous.status).toBe(401);

    const customer = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('authorization', `Bearer ${accessTokenFor('customer')}`);
    expect(customer.status).toBe(403);
  });

  it('guards the storefront merchandising routes', async () => {
    const anonymous = await request(app).get('/api/v1/admin/categories');
    expect(anonymous.status).toBe(401);

    const customer = await request(app)
      .get('/api/v1/admin/categories')
      .set('authorization', `Bearer ${accessTokenFor('customer')}`);
    expect(customer.status).toBe(403);
  });

  it('presigns homepage images under the homepage prefix', async () => {
    const response = await request(app)
      .post('/api/v1/admin/uploads')
      .set('authorization', `Bearer ${accessTokenFor()}`)
      .send({
        usage: 'homepage',
        filename: 'hero.png',
        contentType: 'image/png',
        size: 1024,
      });
    expect(response.status).toBe(201);
    expect(response.body.data.upload.key).toMatch(/^homepage\//);
    expect(response.body.data.upload.publicUrl).toContain('/shop-hub/homepage/');
  });

  it('validates merchandising writes before touching the database', async () => {
    const token = accessTokenFor();

    const category = await request(app)
      .post('/api/v1/admin/categories')
      .set('authorization', `Bearer ${token}`)
      .send({});
    expect(category.status).toBe(400);
    expect(category.body.error.details[0].path).toEqual(['body', 'name']);

    const image = await request(app)
      .post('/api/v1/admin/categories')
      .set('authorization', `Bearer ${token}`)
      .send({ name: 'Lighting', imageKey: 'products/not-a-category.jpg' });
    expect(image.status).toBe(400);
    expect(image.body.error.details[0].path).toEqual(['body', 'imageKey']);

    const upload = await request(app)
      .post('/api/v1/admin/uploads')
      .set('authorization', `Bearer ${token}`)
      .send({ filename: 'lamp.txt', contentType: 'text/plain', size: 10 });
    expect(upload.status).toBe(400);
    expect(upload.body.error.details[0].path).toEqual(['body', 'contentType']);

    const product = await request(app)
      .patch('/api/v1/admin/products/not-a-uuid/featured')
      .set('authorization', `Bearer ${token}`)
      .send({ isFeatured: true });
    expect(product.status).toBe(400);
    expect(product.body.error.details[0].path).toEqual(['params', 'id']);

    const homepage = await request(app)
      .patch('/api/v1/admin/homepage')
      .set('authorization', `Bearer ${token}`)
      .send({ config: {} });
    expect(homepage.status).toBe(400);
  });

  it('validates the dashboard range before touching the database', async () => {
    const response = await request(app)
      .get('/api/v1/admin/dashboard?days=14')
      .set('authorization', `Bearer ${accessTokenFor()}`);
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(['query', 'days']);
  });
});
