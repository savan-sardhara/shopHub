import { PaginationMeta } from './api.models';

export type ReviewSort = 'recent' | 'helpful' | 'rating_desc' | 'rating_low';
export type ReviewStatus = 'published' | 'hidden';

export interface RatingSummary {
  totalReviews: number;
  averageRating: number;
  ratingCounts: Record<string, number>;
}

export interface ReviewProduct {
  id: string;
  title: string | null;
  slug: string | null;
  imageUrl: string | null;
}

export interface ProductReview {
  id: string;
  productId: string;
  rating: number;
  title: string | null;
  body: string;
  authorName: string;
  authorEmail?: string | null;
  verifiedPurchase: boolean;
  sellerReply: string | null;
  sellerRepliedAt: string | null;
  sellerStoreName: string | null;
  helpfulCount: number;
  unhelpfulCount: number;
  myVote: number;
  createdAt: string;
  updatedAt: string;
  status?: ReviewStatus;
  product?: ReviewProduct;
  orderId?: string | null;
  orderNumber?: string | null;
  orderedQuantity?: number;
}

export interface ReviewViewer {
  canReview: boolean;
  hasPurchased: boolean;
  hasReviewed: boolean;
  reviewId: string | null;
}

export interface ProductReviewResult {
  summary: RatingSummary;
  items: ProductReview[];
  meta: PaginationMeta;
  viewer: ReviewViewer;
}

export interface ReviewVoteResult {
  reviewId: string;
  helpfulCount: number;
  unhelpfulCount: number;
  myVote: number;
}

export interface SellerReviewStats {
  totalReviews: number;
  publishedReviews: number;
  unansweredReviews: number;
  averageRating: number;
}

export interface SellerReviewProduct {
  id: string;
  title: string;
  slug: string;
  status: string;
  imageUrl: string | null;
  reviewCount: number;
  unansweredCount: number;
  averageRating: number;
}

export interface SellerReviewListFilters {
  status?: ReviewStatus;
  productId?: string;
  q?: string;
  page?: number;
  limit?: number;
}

export interface SellerReviewListResult {
  items: ProductReview[];
  meta: PaginationMeta;
}
