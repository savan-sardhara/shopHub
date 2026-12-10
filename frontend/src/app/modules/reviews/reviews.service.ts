import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess, PaginationMeta } from '../../core/models/api.models';
import {
  AdminReviewListFilters,
  AdminReviewListResult,
  ProductReviewResult,
  RatingSummary,
  ReviewSort,
  ReviewStatus,
  ReviewVoteResult,
  SellerReviewListFilters,
  SellerReviewListResult,
  SellerReviewStats,
} from '../../core/models/review.models';
import { environment } from '../../../environments/environment';

const emptyMeta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };

@Injectable({ providedIn: 'root' })
export class ReviewsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  getProductReviews(
    slug: string,
    sort: ReviewSort = 'recent',
    page = 1,
    limit = 6,
  ): Observable<ProductReviewResult> {
    const params = new HttpParams().set('sort', sort).set('page', page).set('limit', limit);

    return this.http
      .get<ApiSuccess<ProductReviewResult>>(
        `${this.baseUrl}/products/${encodeURIComponent(slug)}/reviews`,
        { params },
      )
      .pipe(map((response) => response.data));
  }

  createReview(
    slug: string,
    payload: { rating: number; title?: string; body: string },
  ): Observable<{ review: ProductReviewResult['items'][number]; summary: RatingSummary }> {
    return this.http
      .post<ApiSuccess<{ review: ProductReviewResult['items'][number]; summary: RatingSummary }>>(
        `${this.baseUrl}/products/${encodeURIComponent(slug)}/reviews`,
        payload,
      )
      .pipe(map((response) => response.data));
  }

  vote(reviewId: string, vote: -1 | 0 | 1): Observable<ReviewVoteResult> {
    return this.http
      .patch<ApiSuccess<ReviewVoteResult>>(
        `${this.baseUrl}/reviews/${encodeURIComponent(reviewId)}/vote`,
        { vote },
      )
      .pipe(map((response) => response.data));
  }

  listSellerReviews(filters: SellerReviewListFilters = {}): Observable<SellerReviewListResult> {
    let params = new HttpParams();
    if (filters.status) {
      params = params.set('status', filters.status);
    }
    if (filters.q) {
      params = params.set('q', filters.q);
    }
    params = params.set('page', filters.page ?? 1).set('limit', filters.limit ?? 20);

    return this.http
      .get<ApiSuccess<SellerReviewListResult['items']>>(`${this.baseUrl}/seller/reviews`, {
        params,
      })
      .pipe(
        map((response) => ({
          items: response.data,
          meta: response.meta ?? emptyMeta,
        })),
      );
  }

  getSellerStats(): Observable<SellerReviewStats> {
    return this.http
      .get<ApiSuccess<{ stats: SellerReviewStats }>>(`${this.baseUrl}/seller/reviews/stats`)
      .pipe(map((response) => response.data.stats));
  }

  reply(reviewId: string, reply: string): Observable<{ reviewId: string; sellerReply: string }> {
    return this.http
      .post<ApiSuccess<{ reviewId: string; sellerReply: string }>>(
        `${this.baseUrl}/seller/reviews/${encodeURIComponent(reviewId)}/reply`,
        { reply },
      )
      .pipe(map((response) => response.data));
  }

  listAdminReviews(filters: AdminReviewListFilters = {}): Observable<AdminReviewListResult> {
    let params = new HttpParams();
    if (filters.status) {
      params = params.set('status', filters.status);
    }
    if (filters.q) {
      params = params.set('q', filters.q);
    }
    params = params.set('page', filters.page ?? 1).set('limit', filters.limit ?? 20);

    return this.http
      .get<ApiSuccess<AdminReviewListResult['items']>>(`${this.baseUrl}/admin/reviews`, {
        params,
      })
      .pipe(
        map((response) => ({
          items: response.data,
          meta: response.meta ?? emptyMeta,
        })),
      );
  }

  moderate(
    reviewId: string,
    status: ReviewStatus,
  ): Observable<{ reviewId: string; status: ReviewStatus }> {
    return this.http
      .patch<ApiSuccess<{ reviewId: string; status: ReviewStatus }>>(
        `${this.baseUrl}/admin/reviews/${encodeURIComponent(reviewId)}`,
        { status },
      )
      .pipe(map((response) => response.data));
  }
}
