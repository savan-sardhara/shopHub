const { getPublicUrl } = require('../../infra/storage');

const toIsoString = (value) => {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value ? String(value) : null;
};

const toNumber = (value) => Number(value || 0);

const presentPublicReview = (row) => ({
  id: row.id,
  productId: row.product_id,
  rating: toNumber(row.rating),
  title: row.title || null,
  body: row.body,
  authorName: row.author_name || 'ShopHub customer',
  verifiedPurchase: Boolean(row.order_item_id),
  sellerReply: row.seller_reply || null,
  sellerRepliedAt: toIsoString(row.seller_replied_at),
  sellerStoreName: row.seller_store_name || null,
  helpfulCount: toNumber(row.helpful_count),
  unhelpfulCount: toNumber(row.unhelpful_count),
  myVote: toNumber(row.my_vote),
  createdAt: toIsoString(row.created_at),
  updatedAt: toIsoString(row.updated_at),
});

const presentReviewSummary = (row) => ({
  totalReviews: toNumber(row.total_reviews),
  averageRating: Number(row.average_rating || 0),
  ratingCounts: {
    1: toNumber(row.one_star),
    2: toNumber(row.two_star),
    3: toNumber(row.three_star),
    4: toNumber(row.four_star),
    5: toNumber(row.five_star),
  },
});

const presentSellerReview = (row) => ({
  ...presentPublicReview(row),
  status: row.status,
  authorEmail: row.author_email || null,
  product: {
    id: row.product_id,
    title: row.product_title || null,
    slug: row.product_slug || null,
    imageUrl: row.image_key ? getPublicUrl(row.image_key) : null,
  },
  orderId: row.order_id || null,
  orderNumber: row.order_number || null,
  orderedQuantity: toNumber(row.ordered_quantity),
});

const presentSellerReviewProduct = (row) => ({
  id: row.id,
  title: row.title,
  slug: row.slug,
  status: row.status,
  imageUrl: row.image_key ? getPublicUrl(row.image_key) : null,
  reviewCount: toNumber(row.review_count),
  unansweredCount: toNumber(row.unanswered_count),
  averageRating: Number(row.average_rating || 0),
});

const presentSellerReviewStats = (row) => ({
  totalReviews: toNumber(row.total_reviews),
  publishedReviews: toNumber(row.published_reviews),
  unansweredReviews: toNumber(row.unanswered_reviews),
  averageRating: Number(row.average_rating || 0),
});

module.exports = {
  presentPublicReview,
  presentReviewSummary,
  presentSellerReview,
  presentSellerReviewProduct,
  presentSellerReviewStats,
};
