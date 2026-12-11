import { Component, computed, inject, resource, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { firstValueFrom, finalize } from 'rxjs';
import { SellerProfile, SellerStatus } from '../../../core/models/identity.models';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { AdminService } from '../admin.service';

const statusTabs: Array<{ label: string; value: SellerStatus }> = [
  { label: 'Pending applications', value: 'pending' },
  { label: 'Approved sellers', value: 'approved' },
  { label: 'Rejected applications', value: 'rejected' },
];

@Component({
  selector: 'app-admin-sellers',
  imports: [RouterLink],
  templateUrl: './admin-sellers.html',
})
export class AdminSellersPage {
  private readonly admin = inject(AdminService);

  protected readonly tabs = statusTabs;
  protected readonly status = signal<SellerStatus>('pending');
  protected readonly page = signal(1);
  protected readonly moderatingId = signal<string | null>(null);
  protected readonly rejectingId = signal<string | null>(null);
  protected readonly rejectionReason = signal('');
  protected readonly message = signal('');
  protected readonly errorMessage = signal('');

  protected readonly filters = computed(() => ({
    status: this.status(),
    page: this.page(),
    limit: 20,
  }));

  protected readonly sellers = resource({
    params: () => this.filters(),
    loader: ({ params }) => firstValueFrom(this.admin.listSellers(params)),
    defaultValue: {
      items: [] as SellerProfile[],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    },
  });

  protected readonly meta = computed(() => this.sellers.value().meta);
  protected readonly isLoading = computed(() => this.sellers.status() === 'loading');

  constructor() {
    inject(Title).setTitle('Sellers · ShopHub Admin');
  }

  protected selectStatus(status: SellerStatus): void {
    this.status.set(status);
    this.page.set(1);
    this.message.set('');
    this.errorMessage.set('');
    this.cancelReject();
  }

  protected approve(seller: SellerProfile): void {
    this.message.set('');
    this.errorMessage.set('');
    this.moderatingId.set(seller.id);
    this.admin
      .moderate(seller.id, 'approved')
      .pipe(finalize(() => this.moderatingId.set(null)))
      .subscribe({
        next: () => {
          this.sellers.reload();
          this.message.set(`${seller.storeName} approved.`);
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not approve this seller.'));
        },
      });
  }

  protected startReject(seller: SellerProfile): void {
    this.message.set('');
    this.errorMessage.set('');
    this.rejectingId.set(seller.id);
    this.rejectionReason.set('');
  }

  protected cancelReject(): void {
    this.rejectingId.set(null);
    this.rejectionReason.set('');
  }

  protected confirmReject(seller: SellerProfile): void {
    const reason = this.rejectionReason().trim();
    if (!reason) {
      this.errorMessage.set('Add a short reason so the seller knows what to change.');
      return;
    }

    this.errorMessage.set('');
    this.moderatingId.set(seller.id);
    this.admin
      .moderate(seller.id, 'rejected', reason)
      .pipe(finalize(() => this.moderatingId.set(null)))
      .subscribe({
        next: () => {
          this.cancelReject();
          this.sellers.reload();
          this.message.set(`${seller.storeName} sent back for changes.`);
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not update this application.'));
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
