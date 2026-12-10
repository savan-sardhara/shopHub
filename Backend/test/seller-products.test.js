const request = require('supertest');
const app = require('../app');
const { signAccessToken } = require('../src/utils/tokens');
const {
  presentSellerProductDetail,
  presentSellerProductSummary,
  presentSellerProductStats,
} = require('../src/modules/seller-products/presenter');
const {
  createProductBody,
  updateProductBody,
  uploadBody,
} = require('../src/modules/seller-products/validation');

const accessTokenFor = (role = 'seller') =>
  signAccessToken({ sub: 'user-123', role, email: 'seller@example.com' });

const validProduct = {
  categoryId: '01975f6c-2222-7000-8000-000000000002',
  title: 'Hand-thrown stoneware vase',
  brand: 'Mitti Studio',
  description: 'A wheel-thrown vase with a soft matte glaze.',
  pricePaise: 189000,
  compareAtPricePaise: 220000,
  stockQuantity: 6,
  status: 'active',
  images: [
    {
      storageKey: 'products/01975f6c-3333-7000-8000-000000000003-vase.png',
      alt: 'Hand-thrown stoneware vase',
    },
  ],
};

describe('seller product validation', () => {
  it('accepts a complete product', () => {
    const parsed = createProductBody.parse(validProduct);
    expect(parsed.status).toBe('active');
    expect(parsed.attributes).toEqual({});
  });

  it('rejects a compare-at price below the selling price', () => {
    const result = createProductBody.safeParse({
      ...validProduct,
      compareAtPricePaise: 100000,
    });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].path).toEqual(['compareAtPricePaise']);
  });

  it('limits product images to four', () => {
    const images = Array.from({ length: 5 }, (_, index) => ({
      storageKey: `products/01975f6c-3333-7000-8000-00000000000${index}-vase.png`,
      alt: `View ${index + 1}`,
    }));
    const result = createProductBody.safeParse({ ...validProduct, images });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].path).toEqual(['images']);
  });

  it('requires at least one uploaded product image', () => {
    const result = createProductBody.safeParse({ ...validProduct, images: [] });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].path).toEqual(['images']);
  });

  it('rejects non-product image keys', () => {
    const result = createProductBody.safeParse({
      ...validProduct,
      images: [{ storageKey: 'seller-docs/pan.pdf', alt: 'PAN' }],
    });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].path).toEqual(['images', 0, 'storageKey']);
  });

  it('requires at least one field on updates', () => {
    expect(updateProductBody.safeParse({}).success).toBe(false);
    expect(updateProductBody.parse({ stockQuantity: 4 }).stockQuantity).toBe(4);
  });

  it('limits uploads to web image types and 5 MB', () => {
    expect(
      uploadBody.safeParse({
        filename: 'vase.png',
        contentType: 'image/png',
        size: 320000,
      }).success,
    ).toBe(true);
    expect(
      uploadBody.safeParse({
        filename: 'vase.pdf',
        contentType: 'application/pdf',
        size: 320000,
      }).success,
    ).toBe(false);
    expect(
      uploadBody.safeParse({
        filename: 'vase.png',
        contentType: 'image/png',
        size: 6 * 1024 * 1024,
      }).success,
    ).toBe(false);
  });
});

describe('seller product presenter', () => {
  const row = {
    id: '01975f6c-1111-7000-8000-000000000001',
    slug: 'hand-thrown-stoneware-vase',
    title: 'Hand-thrown stoneware vase',
    brand: 'Mitti Studio',
    category_id: '01975f6c-2222-7000-8000-000000000002',
    category_name: 'Ceramics & Tableware',
    category_slug: 'ceramics-tableware',
    price_paise: 189000,
    compare_at_price_paise: 220000,
    currency: 'INR',
    stock_quantity: 6,
    status: 'active',
    description: 'A wheel-thrown vase with a soft matte glaze.',
    attributes: { material: 'Stoneware' },
    primary_image_key: 'products/vase.png',
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-02T00:00:00.000Z'),
  };

  it('maps the seller summary shape', () => {
    const product = presentSellerProductSummary(row);
    expect(product.pricePaise).toBe(189000);
    expect(product.category.slug).toBe('ceramics-tableware');
    expect(product.status).toBe('active');
    expect(product.primaryImageUrl).toContain('/products/vase.png');
  });

  it('includes editable images and raw attributes in detail', () => {
    const product = presentSellerProductDetail(row, [
      {
        id: 'image-1',
        storage_key: 'products/vase.png',
        alt_text: 'Vase',
        position: 0,
      },
    ]);
    expect(product.attributes.material).toBe('Stoneware');
    expect(product.images[0].storageKey).toBe('products/vase.png');
    expect(product.images[0].url).toContain('/products/vase.png');
  });

  it('normalizes dashboard product stats and low-stock summaries', () => {
    const stats = presentSellerProductStats(
      {
        total: 8,
        active: 4,
        draft: 2,
        archived: 2,
        out_of_stock: 1,
        low_stock: 2,
        active_stock_units: 17,
      },
      5,
      [row],
    );
    expect(stats).toMatchObject({
      total: 8,
      active: 4,
      draft: 2,
      archived: 2,
      outOfStock: 1,
      lowStock: 2,
      activeStockUnits: 17,
      lowStockThreshold: 5,
    });
    expect(stats.lowStockProducts[0].title).toBe(row.title);
  });
});

describe('seller product routes', () => {
  it('blocks non-sellers from the seller product API', async () => {
    const response = await request(app)
      .get('/api/v1/seller/products')
      .set('authorization', `Bearer ${accessTokenFor('customer')}`);
    expect(response.status).toBe(403);
  });

  it('blocks non-sellers from seller product stats', async () => {
    const response = await request(app)
      .get('/api/v1/seller/products/stats')
      .set('authorization', `Bearer ${accessTokenFor('customer')}`);
    expect(response.status).toBe(403);
  });

  it('validates product payloads before touching the database', async () => {
    const response = await request(app)
      .post('/api/v1/seller/products')
      .set('authorization', `Bearer ${accessTokenFor()}`)
      .send({ ...validProduct, images: [] });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(['body', 'images']);
  });

  it('signs a seller product image upload', async () => {
    const response = await request(app)
      .post('/api/v1/seller/uploads')
      .set('authorization', `Bearer ${accessTokenFor()}`)
      .send({ filename: 'Vase Photo.png', contentType: 'image/png', size: 120000 });
    expect(response.status).toBe(201);
    expect(response.body.data.upload.key.startsWith('products/')).toBe(true);
    expect(response.body.data.upload.key.endsWith('-vase-photo.png')).toBe(true);
    expect(response.body.data.upload.url).toContain('X-Amz-Signature');
  });
});
