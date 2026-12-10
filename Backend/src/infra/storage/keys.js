const { newId } = require('../../utils/id');

const PREFIXES = {
  PRODUCTS: 'products',
  CATEGORIES: 'categories',
  HOMEPAGE: 'homepage',
  AVATARS: 'avatars',
  SELLER_DOCS: 'seller-docs',
  ORDERS: 'orders',
};

const PUBLIC_PREFIXES = [PREFIXES.PRODUCTS, PREFIXES.CATEGORIES, PREFIXES.HOMEPAGE];

const sanitizeFilename = (filename) => {
  const normalized = String(filename || 'file')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'file';
};

const buildObjectKey = (prefix, filename) => {
  if (!Object.values(PREFIXES).includes(prefix)) {
    throw new Error(`Unknown storage prefix: ${prefix}`);
  }
  return `${prefix}/${newId()}-${sanitizeFilename(filename)}`;
};

module.exports = { PREFIXES, PUBLIC_PREFIXES, sanitizeFilename, buildObjectKey };
