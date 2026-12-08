const request = require('supertest');
const app = require('../app');
const { presentProductSummary, presentProductDetail } = require('../src/modules/catalog/presenter');
const { productListQuery } = require('../src/modules/catalog/validation');

const productRow = {
  id: '01975f6c-1111-7000-8000-000000000001',
  slug: 'titli-hand-painted-teapot',
  title: 'Titli hand-painted teapot',
  brand: 'Mitti Studio',
  category_id: '01975f6c-2222-7000-8000-000000000002',
  category_name: 'Ceramics & Tableware',
  category_slug: 'ceramics-tableware',
  price_paise: 289000,
  compare_at_price_paise: 340000,
  currency: 'INR',
  stock_quantity: 0,
  is_featured: true,
  attributes: { material: 'Stoneware', burn_time: '45 hours' },
  primary_image_key: 'products/seed/titli-hand-painted-teapot-1.svg',
  created_at: new Date('2026-01-01T00:00:00.000Z'),
};

describe('catalog validation', () => {
  it('rejects a limit above the maximum', async () => {
    const response = await request(app).get('/api/v1/products?limit=500');
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(['query', 'limit']);
  });

  it('rejects an unknown sort option', async () => {
    const response = await request(app).get('/api/v1/products?sort=popular');
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(['query', 'sort']);
  });

  it('converts rupee price filters to paise', () => {
    const parsed = productListQuery.parse({ min_price: '1000', max_price: '9000' });
    expect(parsed.min_price).toBe(100000);
    expect(parsed.max_price).toBe(900000);
  });

  it('rejects an inverted price range', async () => {
    const response = await request(app).get('/api/v1/products?min_price=5000&max_price=1000');
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(['query', 'min_price']);
  });

  it('rejects an invalid product slug', async () => {
    const response = await request(app).get('/api/v1/products/Not_A_Slug');
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(['params', 'slug']);
  });
});

describe('catalog presenter', () => {
  it('maps product summaries to the public shape', () => {
    const product = presentProductSummary(productRow);

    expect(product.discountPercent).toBe(15);
    expect(product.inStock).toBe(false);
    expect(product.stockQuantity).toBe(0);
    expect(product.primaryImageUrl).toBe(
      'http://localhost:9000/shop-hub/products/seed/titli-hand-painted-teapot-1.svg',
    );
    expect(product.attributes).toEqual([
      { label: 'Material', value: 'Stoneware' },
      { label: 'Burn time', value: '45 hours' },
    ]);
    expect(product.createdAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('maps detail images without exposing storage keys', () => {
    const detail = presentProductDetail({ ...productRow, description: 'A hand-painted teapot.' }, [
      {
        id: '01975f6c-3333-7000-8000-000000000003',
        storage_key: 'products/seed/titli-hand-painted-teapot-2.svg',
        alt_text: 'Titli teapot detail',
        position: 1,
      },
    ]);

    expect(detail.description).toBe('A hand-painted teapot.');
    expect(detail.images).toEqual([
      {
        id: '01975f6c-3333-7000-8000-000000000003',
        url: 'http://localhost:9000/shop-hub/products/seed/titli-hand-painted-teapot-2.svg',
        alt: 'Titli teapot detail',
        position: 1,
      },
    ]);
    expect(detail.images[0]).not.toHaveProperty('storage_key');
  });
});
