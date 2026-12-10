const fs = require('node:fs/promises');
const path = require('node:path');
const storage = require('../../../src/infra/storage');
const config = require('../config');

const contentTypes = {
  '.avif': 'image/avif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const contentTypeFor = (fileName) =>
  contentTypes[path.extname(fileName).toLowerCase()] || 'application/octet-stream';

const uploadFile = async ({ key, localPath, cacheControl }) => {
  const body = await fs.readFile(localPath);
  await storage.putObject({
    key,
    body,
    contentType: contentTypeFor(localPath),
    cacheControl: cacheControl || 'public, max-age=31536000, immutable',
  });
  return key;
};

const productKey = (product, fileName) =>
  `${storage.PREFIXES.PRODUCTS}/${config.collectionPrefix}/${product.productId}-${product.slug}/${storage.sanitizeFilename(fileName)}`;

const categoryKey = (categorySlug, fileName) =>
  `${storage.PREFIXES.CATEGORIES}/${config.collectionPrefix}/${categorySlug}-${storage.sanitizeFilename(fileName)}`;

const homepageKey = (fileName) =>
  `${storage.PREFIXES.HOMEPAGE}/${config.collectionPrefix}/${storage.sanitizeFilename(fileName)}`;

const uploadInBatches = async (tasks, concurrency = config.imageConcurrency) => {
  let cursor = 0;
  const workers = Array.from({ length: Math.max(1, concurrency) }, async () => {
    while (cursor < tasks.length) {
      const index = cursor;
      cursor += 1;
      await tasks[index]();
    }
  });
  await Promise.all(workers);
};

module.exports = { uploadFile, uploadInBatches, productKey, categoryKey, homepageKey };
