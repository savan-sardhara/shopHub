const { query } = require('../../config/db');

const run = (client, text, params) => (client ? client.query(text, params) : query(text, params));

const voteTotalsJoin = `
  LEFT JOIN (
    SELECT review_id,
           count(*) FILTER (WHERE vote = 1)::int AS helpful_count,
           count(*) FILTER (WHERE vote = -1)::int AS unhelpful_count
    FROM review_votes
    GROUP BY review_id
  ) vt ON vt.review_id = r.id
`;

const publicReviewColumns = `
  r.id,
  r.product_id,
  r.user_id,
  r.order_item_id,
  r.rating,
  r.title,
  r.body,
  r.status,
  r.seller_reply,
  r.seller_replied_at,
  r.created_at,
  r.updated_at,
  u.full_name AS author_name,
  sp.store_name AS seller_store_name,
  COALESCE(vt.helpful_count, 0)::int AS helpful_count,
  COALESCE(vt.unhelpful_count, 0)::int AS unhelpful_count,
  COALESCE(mv.vote, 0)::smallint AS my_vote
`;

const sellerReviewColumns = `
  r.id,
  r.product_id,
  r.user_id,
  r.order_item_id,
  r.rating,
  r.title,
  r.body,
  r.status,
  r.seller_reply,
  r.seller_replied_at,
  r.created_at,
  r.updated_at,
  u.full_name AS author_name,
  u.email AS author_email,
  sp.store_name AS seller_store_name,
  oi.title AS product_title,
  oi.product_slug,
  oi.image_key,
  oi.quantity AS ordered_quantity,
  o.id AS order_id,
  o.order_number,
  COALESCE(vt.helpful_count, 0)::int AS helpful_count,
  COALESCE(vt.unhelpful_count, 0)::int AS unhelpful_count
`;

const publicSortClauses = {
  recent: 'r.created_at DESC, r.id DESC',
  helpful: 'COALESCE(vt.helpful_count, 0) DESC, r.created_at DESC, r.id DESC',
  rating_desc: 'r.rating DESC, r.created_at DESC, r.id DESC',
  rating_low: 'r.rating ASC, r.created_at DESC, r.id DESC',
};

const findProductReviewById = async (reviewId, viewerId = null, client = null) => {
  const result = await run(
    client,
    `SELECT ${publicReviewColumns}
     FROM product_reviews r
     JOIN users u ON u.id = r.user_id
     JOIN products p ON p.id = r.product_id
     LEFT JOIN seller_profiles sp ON sp.id = p.seller_id
     ${voteTotalsJoin}
     LEFT JOIN review_votes mv ON mv.review_id = r.id AND mv.user_id = $2
     WHERE r.id = $1`,
    [reviewId, viewerId],
  );
  return result.rows[0] || null;
};

const listProductReviews = async ({ productId, viewerId, sort, limit, offset }) => {
  const orderBy = publicSortClauses[sort] || publicSortClauses.recent;
  const rowsPromise = run(
    null,
    `SELECT ${publicReviewColumns}
     FROM product_reviews r
     JOIN users u ON u.id = r.user_id
     JOIN products p ON p.id = r.product_id
     LEFT JOIN seller_profiles sp ON sp.id = p.seller_id
     ${voteTotalsJoin}
     LEFT JOIN review_votes mv ON mv.review_id = r.id AND mv.user_id = $2
     WHERE r.product_id = $1 AND r.status = 'published'
     ORDER BY ${orderBy}
     LIMIT $3 OFFSET $4`,
    [productId, viewerId, limit, offset],
  );

  const totalPromise = run(
    null,
    `SELECT count(*)::int AS total
     FROM product_reviews
     WHERE product_id = $1 AND status = 'published'`,
    [productId],
  );

  const [rowsResult, totalResult] = await Promise.all([rowsPromise, totalPromise]);
  return { rows: rowsResult.rows, total: totalResult.rows[0].total };
};

const getProductReviewSummary = async (productId, client = null) => {
  const result = await run(
    client,
    `SELECT count(*)::int AS total_reviews,
            COALESCE(round(avg(rating)::numeric, 1), 0)::float AS average_rating,
            count(*) FILTER (WHERE rating = 5)::int AS five_star,
            count(*) FILTER (WHERE rating = 4)::int AS four_star,
            count(*) FILTER (WHERE rating = 3)::int AS three_star,
            count(*) FILTER (WHERE rating = 2)::int AS two_star,
            count(*) FILTER (WHERE rating = 1)::int AS one_star
     FROM product_reviews
     WHERE product_id = $1 AND status = 'published'`,
    [productId],
  );
  return result.rows[0];
};

const findDeliveredPurchase = async (productId, userId, client = null) => {
  const result = await run(
    client,
    `SELECT oi.id AS order_item_id, o.id AS order_id
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     WHERE oi.product_id = $1 AND o.user_id = $2 AND o.status = 'delivered'
     ORDER BY o.placed_at DESC, oi.id DESC
     LIMIT 1`,
    [productId, userId],
  );
  return result.rows[0] || null;
};

const findUserReview = async (productId, userId, client = null) => {
  const result = await run(
    client,
    `SELECT id, status
     FROM product_reviews
     WHERE product_id = $1 AND user_id = $2`,
    [productId, userId],
  );
  return result.rows[0] || null;
};

const createReview = async (data, client) => {
  const result = await run(
    client,
    `INSERT INTO product_reviews (
       id, product_id, user_id, order_item_id, rating, title, body
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      data.id,
      data.productId,
      data.userId,
      data.orderItemId || null,
      data.rating,
      data.title || null,
      data.body,
    ],
  );
  return result.rows[0];
};

const findReviewForVote = async (reviewId, client = null) => {
  const result = await run(
    client,
    `SELECT id, user_id, status
     FROM product_reviews
     WHERE id = $1`,
    [reviewId],
  );
  return result.rows[0] || null;
};

const removeVote = async (reviewId, userId, client = null) => {
  await run(
    client,
    'DELETE FROM review_votes WHERE review_id = $1 AND user_id = $2',
    [reviewId, userId],
  );
};

const upsertVote = async ({ id, reviewId, userId, vote }, client = null) => {
  await run(
    client,
    `INSERT INTO review_votes (id, review_id, user_id, vote)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (review_id, user_id)
     DO UPDATE SET vote = EXCLUDED.vote, updated_at = now()`,
    [id, reviewId, userId, vote],
  );
};

const getVoteAggregate = async (reviewId, userId, client = null) => {
  const result = await run(
    client,
    `SELECT count(*) FILTER (WHERE vote = 1)::int AS helpful_count,
            count(*) FILTER (WHERE vote = -1)::int AS unhelpful_count,
            COALESCE((
              SELECT vote FROM review_votes
              WHERE review_id = $1 AND user_id = $2
            ), 0)::smallint AS my_vote
     FROM review_votes
     WHERE review_id = $1`,
    [reviewId, userId],
  );
  return result.rows[0];
};

const buildSellerReviewFilters = (sellerId, filters) => {
  const params = [sellerId];
  const clauses = ['p.seller_id = $1'];

  if (filters.status) {
    params.push(filters.status);
    clauses.push(`r.status = $${params.length}`);
  }
  if (filters.q) {
    params.push(`%${filters.q}%`);
    const index = params.length;
    clauses.push(
      `(oi.title ILIKE $${index} OR u.full_name ILIKE $${index} OR o.order_number ILIKE $${index} OR r.body ILIKE $${index})`,
    );
  }

  return { params, where: `WHERE ${clauses.join(' AND ')}` };
};

const listSellerReviews = async ({ sellerId, status, q, limit, offset }) => {
  const { params, where } = buildSellerReviewFilters(sellerId, { status, q });
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;

  const rowsPromise = run(
    null,
    `SELECT ${sellerReviewColumns}
     FROM product_reviews r
     JOIN products p ON p.id = r.product_id
     JOIN users u ON u.id = r.user_id
     LEFT JOIN seller_profiles sp ON sp.id = p.seller_id
     LEFT JOIN order_items oi ON oi.id = r.order_item_id
     LEFT JOIN orders o ON o.id = oi.order_id
     ${voteTotalsJoin}
     ${where}
     ORDER BY r.created_at DESC, r.id DESC
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    [...params, limit, offset],
  );

  const totalPromise = run(
    null,
    `SELECT count(*)::int AS total
     FROM product_reviews r
     JOIN products p ON p.id = r.product_id
     JOIN users u ON u.id = r.user_id
     LEFT JOIN order_items oi ON oi.id = r.order_item_id
     LEFT JOIN orders o ON o.id = oi.order_id
     ${where}`,
    params,
  );

  const [rowsResult, totalResult] = await Promise.all([rowsPromise, totalPromise]);
  return { rows: rowsResult.rows, total: totalResult.rows[0].total };
};

const findSellerReviewForUpdate = async (reviewId, sellerId, client) => {
  const result = await run(
    client,
    `SELECT r.id, r.status, r.seller_reply, p.seller_id
     FROM product_reviews r
     JOIN products p ON p.id = r.product_id
     WHERE r.id = $1 AND p.seller_id = $2
     FOR UPDATE OF r`,
    [reviewId, sellerId],
  );
  return result.rows[0] || null;
};

const replyToReview = async ({ reviewId, sellerId, body }, client) => {
  const result = await run(
    client,
    `UPDATE product_reviews
     SET seller_reply = $3, seller_replied_at = now(), seller_replied_by = $2, updated_at = now()
     WHERE id = $1
     RETURNING id`,
    [reviewId, sellerId, body],
  );
  return result.rows[0];
};

const getSellerReviewStats = async (sellerId, client = null) => {
  const result = await run(
    client,
    `SELECT count(*)::int AS total_reviews,
            count(*) FILTER (WHERE r.status = 'published')::int AS published_reviews,
            count(*) FILTER (
              WHERE r.status = 'published' AND r.seller_reply IS NULL
            )::int AS unanswered_reviews,
            COALESCE(round(avg(r.rating) FILTER (WHERE r.status = 'published')::numeric, 1), 0)::float
              AS average_rating
     FROM product_reviews r
     JOIN products p ON p.id = r.product_id
     WHERE p.seller_id = $1`,
    [sellerId],
  );
  return result.rows[0];
};

const buildAdminReviewFilters = (filters) => {
  const params = [];
  const clauses = [];

  if (filters.status) {
    params.push(filters.status);
    clauses.push(`r.status = $${params.length}`);
  }
  if (filters.q) {
    params.push(`%${filters.q}%`);
    const index = params.length;
    clauses.push(
      `(oi.title ILIKE $${index} OR u.full_name ILIKE $${index} OR u.email ILIKE $${index} OR o.order_number ILIKE $${index})`,
    );
  }

  return { params, where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '' };
};

const listAdminReviews = async ({ status, q, limit, offset }) => {
  const { params, where } = buildAdminReviewFilters({ status, q });
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;

  const rowsPromise = run(
    null,
    `SELECT ${sellerReviewColumns}
     FROM product_reviews r
     JOIN products p ON p.id = r.product_id
     JOIN users u ON u.id = r.user_id
     LEFT JOIN seller_profiles sp ON sp.id = p.seller_id
     LEFT JOIN order_items oi ON oi.id = r.order_item_id
     LEFT JOIN orders o ON o.id = oi.order_id
     ${voteTotalsJoin}
     ${where}
     ORDER BY r.created_at DESC, r.id DESC
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    [...params, limit, offset],
  );

  const totalPromise = run(
    null,
    `SELECT count(*)::int AS total
     FROM product_reviews r
     JOIN products p ON p.id = r.product_id
     JOIN users u ON u.id = r.user_id
     LEFT JOIN order_items oi ON oi.id = r.order_item_id
     LEFT JOIN orders o ON o.id = oi.order_id
     ${where}`,
    params,
  );

  const [rowsResult, totalResult] = await Promise.all([rowsPromise, totalPromise]);
  return { rows: rowsResult.rows, total: totalResult.rows[0].total };
};

const findAdminReview = async (reviewId, client = null) => {
  const result = await run(
    client,
    `SELECT id, status FROM product_reviews WHERE id = $1`,
    [reviewId],
  );
  return result.rows[0] || null;
};

const setReviewStatus = async ({ reviewId, status }, client = null) => {
  const result = await run(
    client,
    `UPDATE product_reviews
     SET status = $2, updated_at = now()
     WHERE id = $1
     RETURNING id`,
    [reviewId, status],
  );
  return result.rows[0] || null;
};

module.exports = {
  findProductReviewById,
  listProductReviews,
  getProductReviewSummary,
  findDeliveredPurchase,
  findUserReview,
  createReview,
  findReviewForVote,
  removeVote,
  upsertVote,
  getVoteAggregate,
  listSellerReviews,
  findSellerReviewForUpdate,
  replyToReview,
  getSellerReviewStats,
  listAdminReviews,
  findAdminReview,
  setReviewStatus,
};
