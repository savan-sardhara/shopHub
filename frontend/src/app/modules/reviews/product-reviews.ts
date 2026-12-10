import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ProductReview, ReviewSort } from '../../core/models/review.models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/utils/api-error';
import { ReviewsService } from './reviews.service';

@Component({
  selector: 'app-product-reviews',
  imports: [DatePipe, RouterLink],
  templateUrl: './product-reviews.html',
})
export class ProductReviews {
  private readonly reviewsService = inject(ReviewsService);
  protected readonly auth = inject(AuthService);

  readonly slug = input.required<string>();

  protected readonly sort = signal<ReviewSort>('recent');
  protected readonly page = signal(1);
  protected readonly result = resource({
    params: () => ({ slug: this.slug(), sort: this.sort(), page: this.page() }),
    loader: ({ params }) =>
      firstValueFrom(this.reviewsService.getProductReviews(params.slug, params.sort, params.page)),
  });

  protected readonly summary = computed(() =>
    this.result.hasValue()
      ? this.result.value().summary
      : { totalReviews: 0, averageRating: 0, ratingCounts: {} },
  );
  protected readonly items = computed(() =>
    this.result.hasValue() ? this.result.value().items : [],
  );
  protected readonly viewer = computed(() =>
    this.result.hasValue()
      ? this.result.value().viewer
      : { canReview: false, hasPurchased: false, hasReviewed: false, reviewId: null },
  );
  protected readonly meta = computed(() =>
    this.result.hasValue()
      ? this.result.value().meta
      : { page: 1, limit: 6, total: 0, totalPages: 0 },
  );
  protected readonly loading = computed(() => this.result.status() === 'loading');
  protected readonly sortedCounts = computed(() =>
    [5, 4, 3, 2, 1].map((rating) => ({
      rating,
      count: this.summary().ratingCounts[String(rating)] ?? 0,
    })),
  );
  protected readonly maxCount = computed(() =>
    Math.max(1, ...this.sortedCounts().map((entry) => entry.count)),
  );

  protected readonly rating = signal(5);
  protected readonly hoverRating = signal(0);
  protected readonly title = signal('');
  protected readonly body = signal('');
  protected readonly submitting = signal(false);
  protected readonly formError = signal('');
  protected readonly formSuccess = signal('');

  protected setSort(value: string): void {
    this.sort.set(value as ReviewSort);
    this.page.set(1);
  }

  protected goToPage(page: number): void {
    if (page < 1 || page > this.meta().totalPages || page === this.page()) {
      return;
    }
    this.page.set(page);
  }

  protected setRating(value: number): void {
    this.rating.set(value);
  }

  protected submitReview(): void {
    if (!this.auth.isAuthenticated() || this.submitting()) {
      return;
    }
    const body = this.body().trim();
    if (body.length < 10) {
      this.formError.set('Share at least 10 characters about the product.');
      return;
    }

    this.submitting.set(true);
    this.formError.set('');
    this.formSuccess.set('');
    this.reviewsService
      .createReview(this.slug(), {
        rating: this.rating(),
        title: this.title().trim() || undefined,
        body,
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.formSuccess.set('Your review is published.');
          this.title.set('');
          this.body.set('');
          this.rating.set(5);
          this.result.reload();
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          this.formError.set(apiErrorMessage(error, 'We could not publish your review.'));
        },
      });
  }

  protected vote(review: ProductReview, value: -1 | 1): void {
    if (!this.auth.isAuthenticated()) {
      this.formError.set('Sign in to vote on reviews.');
      return;
    }
    const nextVote: -1 | 0 | 1 = review.myVote === value ? 0 : value;
    this.reviewsService.vote(review.id, nextVote).subscribe({
      next: () => this.result.reload(),
      error: (error: unknown) => {
        this.formError.set(apiErrorMessage(error, 'We could not record your vote.'));
      },
    });
  }
}
