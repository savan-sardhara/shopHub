import { DatePipe } from '@angular/common';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PaginationMeta } from '../../../core/models/api.models';
import {
  ProductReview,
  ReviewStatus,
  SellerReviewProduct,
} from '../../../core/models/review.models';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { ReviewsService } from '../../reviews/reviews.service';

const emptyMeta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };

const statusOptions: Array<{ label: string; value: ReviewStatus | undefined }> = [
  { label: 'All reviews', value: undefined },
  { label: 'Published', value: 'published' },
  { label: 'Hidden', value: 'hidden' },
];

@Component({
  selector: 'app-seller-reviews',
  imports: [DatePipe, RouterLink],
  templateUrl: './seller-reviews.html',
})
export class SellerReviewsPage {
  private readonly reviewsService = inject(ReviewsService);

  protected readonly statusOptions = statusOptions;
  protected readonly status = signal<ReviewStatus | undefined>(undefined);
  protected readonly selectedProductId = signal<string | undefined>(undefined);
  protected readonly query = signal('');
  protected readonly appliedQuery = signal('');
  protected readonly page = signal(1);

  protected readonly filters = computed(() => ({
    status: this.status(),
    productId: this.selectedProductId(),
    q: this.appliedQuery() || undefined,
    page: this.page(),
    limit: 20,
  }));

  protected readonly reviews = resource({
    params: () => this.filters(),
    loader: ({ params }) => firstValueFrom(this.reviewsService.listSellerReviews(params)),
    defaultValue: { items: [] as ProductReview[], meta: emptyMeta },
  });
  protected readonly stats = resource({
    loader: () => firstValueFrom(this.reviewsService.getSellerStats()),
  });
  protected readonly productTabs = resource({
    loader: () => firstValueFrom(this.reviewsService.getSellerReviewProducts()),
    defaultValue: [] as SellerReviewProduct[],
  });

  protected readonly meta = computed(() => this.reviews.value().meta ?? emptyMeta);
  protected readonly isLoading = computed(() => this.reviews.status() === 'loading');

  protected readonly replyReviewId = signal<string | null>(null);
  protected readonly replyText = signal('');
  protected readonly replySaving = signal(false);
  protected readonly replyError = signal('');

  constructor() {
    inject(Title).setTitle('Reviews · ShopHub Seller');
  }

  protected selectStatus(value: string): void {
    this.status.set(statusOptions.find((option) => option.value === value)?.value);
    this.page.set(1);
  }

  protected selectProduct(productId: string | undefined): void {
    this.selectedProductId.set(productId);
    this.page.set(1);
    this.cancelReply();
  }

  protected search(): void {
    this.appliedQuery.set(this.query().trim());
    this.page.set(1);
  }

  protected startReply(review: ProductReview): void {
    this.replyReviewId.set(review.id);
    this.replyText.set(review.sellerReply || '');
    this.replyError.set('');
  }

  protected cancelReply(): void {
    this.replyReviewId.set(null);
    this.replyText.set('');
    this.replyError.set('');
  }

  protected saveReply(review: ProductReview): void {
    const reply = this.replyText().trim();
    if (!reply || this.replySaving()) {
      this.replyError.set('Write a short reply before publishing.');
      return;
    }

    this.replySaving.set(true);
    this.replyError.set('');
    this.reviewsService.reply(review.id, reply).subscribe({
      next: () => {
        this.replySaving.set(false);
        this.cancelReply();
        this.reviews.reload();
        this.stats.reload();
        this.productTabs.reload();
      },
      error: (error: unknown) => {
        this.replySaving.set(false);
        this.replyError.set(apiErrorMessage(error, 'We could not publish your reply.'));
      },
    });
  }

  protected previousPage(): void {
    this.page.set(Math.max(1, this.page() - 1));
  }

  protected nextPage(): void {
    this.page.set(Math.min(this.meta().totalPages || 1, this.page() + 1));
  }
}
