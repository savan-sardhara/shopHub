const request = require('supertest');
const app = require('../app');
const { newId } = require('../src/utils/id');
const { parsePagination, buildMeta } = require('../src/utils/pagination');
const { toPaise, formatINR } = require('../src/utils/money');
const { slugify } = require('../src/utils/slug');

describe('health', () => {
  it('returns ok', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe('ok');
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('hides unknown routes behind the error envelope', async () => {
    const response = await request(app).get('/api/v1/does-not-exist');
    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.error.message).toContain('not found');
    expect(response.body.error.requestId).toBeTruthy();
  });
});

describe('id', () => {
  it('generates UUID v7 identifiers', () => {
    const id = newId();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('keeps identifiers unique', () => {
    expect(newId()).not.toBe(newId());
  });
});

describe('pagination', () => {
  it('uses defaults', () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: 20, offset: 0 });
  });

  it('clamps invalid and oversized values', () => {
    expect(parsePagination({ page: '0', limit: '500' })).toEqual({
      page: 1,
      limit: 100,
      offset: 0,
    });
    expect(parsePagination({ page: '3', limit: '10' })).toEqual({
      page: 3,
      limit: 10,
      offset: 20,
    });
  });

  it('builds meta', () => {
    expect(buildMeta({ page: 2, limit: 10, total: 35 })).toEqual({
      page: 2,
      limit: 10,
      total: 35,
      totalPages: 4,
    });
    expect(buildMeta({ page: 1, limit: 10, total: 0 }).totalPages).toBe(0);
  });
});

describe('money', () => {
  it('converts rupees to paise', () => {
    expect(toPaise(149)).toBe(14900);
    expect(toPaise('1,499.99')).toBe(149999);
  });

  it('formats paise as Indian rupees', () => {
    expect(formatINR(1499900)).toBe('₹14,999');
    expect(formatINR(149999)).toBe('₹1,499.99');
  });
});

describe('slugify', () => {
  it('creates url-safe slugs', () => {
    expect(slugify('Hand-thrown Stoneware Mug')).toBe('hand-thrown-stoneware-mug');
    expect(slugify('  Café & Co.  ')).toBe('cafe-co');
  });
});
