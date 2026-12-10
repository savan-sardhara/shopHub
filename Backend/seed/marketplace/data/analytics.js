const pageMix = [
  { path: '/', weight: 18 },
  { path: '/shop', weight: 24 },
  { path: '/shop?sort=newest', weight: 7 },
  { path: '/shop?featured=true', weight: 6 },
  { path: '/search', weight: 8 },
  { path: '/product/:slug', weight: 24 },
  { path: '/cart', weight: 5 },
  { path: '/checkout', weight: 3 },
  { path: '/orders', weight: 2 },
  { path: '/wishlist', weight: 3 },
];

const referrers = [
  'google.com',
  'instagram.com',
  'chatgpt.com',
  'linkedin.com',
  'youtube.com',
  'reddit.com',
  'bing.com',
  null,
  null,
  null,
];

const seasonalMultipliers = {
  0: 0.72,
  1: 0.88,
  2: 0.95,
  3: 1.02,
  4: 1.08,
  5: 1.25,
  6: 1.18,
};

module.exports = { pageMix, referrers, seasonalMultipliers };
