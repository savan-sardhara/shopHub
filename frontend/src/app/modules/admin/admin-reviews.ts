import { DatePipe } from '@angular/common';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PaginationMeta } from '../../core/models/api.models';
import { ProductReview, ReviewStatus } from '../../core/models/review.models';
import { apiErrorMessage } from '../../core/utils/api-error';
import { ConfirmDialogService } from '../../shared/ui/confirm-dialog/confirm-dialog.service';
import { ReviewsService } from '../reviews/reviews.service';

const emptyMeta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };

const statusOptions: Array<{ label: string; value: ReviewStatus | undefined }> = [
  { label: 'All reviews', value: undefined },
  { label: 'Published', value: 'published' },
  { label: 'Hidden', value: 'hidden' },
];

@Component({
  selector: 'app-admin-reviews',
  imports: [DatePipe, RouterLink],
  templateUrl: './admin-reviews.html',
})
export class AdminReviewsPage {
  private readonly reviewsService = inject(ReviewsService);
  private readonly dialog = inject(ConfirmDialogService);

  protected readonly statusOptions = statusOptions;
  protected readonly status = signal<ReviewStatus | undefined>(undefined);
  protected readonly query = signal('');
  protected readonly appliedQuery = signal('');
  protected readonly page = signal(1);
  protected readonly moderatingId = signal<string | null>(null);
  protected readonly message = signal('');
  protected readonly error = signal('');

  protected readonly filters = computed(() => ({
    status: this.status(),
    q: this.appliedQuery() || undefined,
    page: this.page(),
    limit: 20,
  }));

  protected readonly reviews = resource({
    params: () => this.filters(),
    loader: ({ params }) => firstValueFrom(this.reviewsService.listAdminReviews(params)),
    defaultValue: { items: [] as ProductReview[], meta: emptyMeta },
  });

  protected readonly meta = computed(() => this.reviews.value().meta ?? emptyMeta);
  protected readonly isLoading = computed(() => this.reviews.status() === 'loading');

  constructor() {
    inject(Title).setTitle('Review moderation · ShopHub Admin');
  }

  protected selectStatus(value: string): void {
    this.status.set(statusOptions.find((option) => option.value === value)?.value);
    this.page.set(1);
  }

  protected search(): void {
    this.appliedQuery.set(this.query().trim());
    this.page.set(1);
  }

  protected async toggle(review: ProductReview): Promise<void> {
    const next: ReviewStatus = review.status === 'hidden' ? 'published' : 'hidden';
    const confirmed = await this.dialog.confirm({
      title: next === 'hidden' ? 'Hide this review?' : 'Publish this review?',
      message:
        next === 'hidden'
          ? 'It will disappear from the product page and rating summary.'
          : 'It will appear on the product page again.',
      confirmLabel: next === 'hidden' ? 'Hide review' : 'Publish review',
      tone: next === 'hidden' ? 'danger' : 'default',
    });
    if (!confirmed) {
      return;
    }

    this.moderatingId.set(review.id);
    this.message.set('');
    this.error.set('');
    this.reviewsService.moderate(review.id, next).subscribe({
      next: () => {
        this.moderatingId.set(null);
        this.message.set(`Review ${next === 'hidden' ? 'hidden' : 'published'}.`);
        this.reviews.reload();
      },
      error: (error: unknown) => {
        this.moderatingId.set(null);
        this.error.set(apiErrorMessage(error, 'We could not update this review.'));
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
