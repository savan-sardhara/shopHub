const { newId } = require('../../../src/utils/id');
const { bulkInsert } = require('./db');
const { addDays, addHours, clampToNow } = require('./dates');
const { createRng, chance, pick, shuffle, weightedPick } = require('./random');
const reviewsData = require('../data/reviews');
const config = require('../config');

const replyStyleByCategory = {
  electronics: 'technical',
  'mobile-audio': 'precise',
  'home-living': 'practical',
  'kitchen-grocery': 'practical',
  'beauty-fragrance': 'stylist',
  'fashion-accessories': 'stylist',
  footwear: 'practical',
  'sports-auto': 'technical',
};

const ratingPool = [
  { value: 5, weight: 47 },
  { value: 4, weight: 30 },
  { value: 3, weight: 13 },
  { value: 2, weight: 6 },
  { value: 1, weight: 4 },
];

const seedReviews = async ({ client, identities, catalog, orderData, returnData, now, logger }) => {
  if (!config.seedOrders) {
    return { reviews: [], votes: [] };
  }

  const rng = createRng(config.randomSeed + 303);
  const products = new Map(
    catalog.products.map((product, index) => [
      product.id,
      { ...product, manifest: catalog.dataset.products[index] },
    ]),
  );
  const sellerByStoreId = new Map(identities.sellers.map((seller) => [seller.storeId, seller]));
  const returnedItemIds = new Set((returnData.returns || []).map((row) => row.order_item_id));

  const itemsByOrder = new Map();
  for (const item of orderData.orderItems) {
    itemsByOrder.set(item.order_id, (itemsByOrder.get(item.order_id) || []).concat(item));
  }

  const reviewable = [];
  for (const order of orderData.orders) {
    if (order.status !== 'delivered') {
      continue;
    }
    const deliveredAt = orderData.statusHistory.find(
      (row) => row.order_id === order.id && row.to_status === 'delivered',
    )?.created_at;
    if (!deliveredAt) {
      continue;
    }
    for (const item of itemsByOrder.get(order.id) || []) {
      if (returnedItemIds.has(item.id)) {
        continue;
      }
      reviewable.push({ order, item, deliveredAt });
    }
  }

  const seenProductCustomer = new Set();
  const reviews = [];
  const votes = [];
  const customers = identities.customers;

  for (const candidate of shuffle(rng, reviewable)) {
    if (reviews.length >= 165) {
      break;
    }
    if (!chance(rng, 0.7)) {
      continue;
    }
    const key = `${candidate.item.product_id}:${candidate.order.user_id}`;
    if (seenProductCustomer.has(key)) {
      continue;
    }
    seenProductCustomer.add(key);

    const product = products.get(candidate.item.product_id);
    if (!product) {
      continue;
    }
    const rating = weightedPick(rng, ratingPool).value;
    const group = rating >= 4 ? 'positive' : rating === 3 ? 'neutral' : 'negative';
    const detailPool =
      reviewsData.categoryDetails[product.storeCategorySlug]?.positive ||
      reviewsData.categoryDetails.electronics.positive;
    const detail =
      reviewsData.categoryDetails[product.storeCategorySlug]?.[group] ||
      reviewsData.categoryDetails.electronics[group] ||
      pick(rng, detailPool);

    const body = [pick(rng, reviewsData.openers[rating]), detail, pick(rng, reviewsData.closers[rating])]
      .filter(Boolean)
      .join(' ');
    const createdAt = clampToNow(
      addDays(candidate.deliveredAt, 1 + Math.floor(rng() * 12)),
      now,
    );
    const seller = sellerByStoreId.get(product.seller_id);
    const wantsReply = chance(rng, rating <= 3 ? 0.62 : 0.34);
    const replyStyle = replyStyleByCategory[product.storeCategorySlug] || 'warm';
    const repliedAt = wantsReply
      ? clampToNow(addHours(createdAt, 6 + Math.floor(rng() * 60)), now)
      : null;
    const reply =
      wantsReply && seller
        ? pick(
            rng,
            reviewsData.repliesByStyle[replyStyle][rating <= 3 ? 'negative' : 'positive'],
          )
            .replaceAll('{title}', product.title)
            .replaceAll('{store}', seller.storeName)
        : null;

    reviews.push({
      id: newId(),
      product_id: product.id,
      user_id: candidate.order.user_id,
      order_item_id: candidate.item.id,
      rating,
      title: pick(rng, reviewsData.titlesByRating[rating]),
      body,
      status: reviews.length < 2 ? 'hidden' : 'published',
      seller_reply: reply,
      seller_replied_at: reply ? repliedAt : null,
      seller_replied_by: reply ? seller.id : null,
      created_at: createdAt,
      updated_at: repliedAt || createdAt,
    });
  }

  const voterPool = customers.filter((customer) => customer.orderTarget > 0);
  for (const review of reviews) {
    if (review.status !== 'published') {
      continue;
    }
    const voteCount = chance(rng, 0.35) ? 1 : chance(rng, 0.55) ? 2 : 0;
    const voters = shuffle(
      rng,
      voterPool.filter((customer) => customer.id !== review.user_id),
    ).slice(0, voteCount);
    voters.forEach((voter, index) => {
      votes.push({
        id: newId(),
        review_id: review.id,
        user_id: voter.id,
        vote: index === 0 && chance(rng, 0.08) ? -1 : 1,
        created_at: clampToNow(addDays(review.created_at, 1 + index), now),
        updated_at: clampToNow(addDays(review.created_at, 1 + index), now),
      });
    });
  }

  await bulkInsert(
    client,
    'product_reviews',
    [
      'id',
      'product_id',
      'user_id',
      'order_item_id',
      'rating',
      'title',
      'body',
      'status',
      'seller_reply',
      'seller_replied_at',
      'seller_replied_by',
      'created_at',
      'updated_at',
    ],
    reviews,
  );

  if (votes.length > 0) {
    await bulkInsert(
      client,
      'review_votes',
      ['id', 'review_id', 'user_id', 'vote', 'created_at', 'updated_at'],
      votes,
    );
  }

  logger.step(
    `Created ${reviews.length} reviews (${reviews.filter((row) => row.seller_reply).length} seller replies, ${votes.length} votes)`,
  );
  return { reviews, votes };
};

module.exports = { seedReviews };
