const {
  buildObjectKey,
  getPublicUrl,
  sanitizeFilename,
  createPresignedUpload,
  createPresignedDownload,
  PREFIXES,
} = require('../src/infra/storage');
const config = require('../src/config/env');

describe('storage keys', () => {
  it('sanitizes filenames', () => {
    expect(sanitizeFilename('My Product Photo (1).PNG')).toBe('my-product-photo-1-.png');
  });

  it('builds keys under known prefixes', () => {
    const key = buildObjectKey(PREFIXES.PRODUCTS, 'Mug.png');
    expect(key.startsWith('products/')).toBe(true);
    expect(key.endsWith('-mug.png')).toBe(true);
  });

  it('rejects unknown prefixes', () => {
    expect(() => buildObjectKey('invoices', 'x.pdf')).toThrow('Unknown storage prefix');
  });

  it('builds path-style public urls', () => {
    expect(getPublicUrl('products/a b.png')).toBe(
      `${config.storage.publicEndpoint}/shop-hub/products/a%20b.png`,
    );
  });
});

describe('presigned urls', () => {
  it('signs uploads against the browser-reachable endpoint', async () => {
    const result = await createPresignedUpload({
      key: 'products/test.png',
      contentType: 'image/png',
      expiresIn: 60,
    });

    expect(result.url.startsWith(`${config.storage.publicEndpoint}/shop-hub/products/test.png?`)).toBe(
      true,
    );
    expect(result.url).toContain('X-Amz-Signature');
    expect(result.expiresIn).toBe(60);
  });

  it('signs downloads against the browser-reachable endpoint', async () => {
    const result = await createPresignedDownload({
      key: 'seller-docs/pan.pdf',
      expiresIn: 60,
    });

    expect(result.url.startsWith(`${config.storage.publicEndpoint}/shop-hub/seller-docs/pan.pdf?`)).toBe(
      true,
    );
    expect(result.url).toContain('X-Amz-Signature');
  });
});
