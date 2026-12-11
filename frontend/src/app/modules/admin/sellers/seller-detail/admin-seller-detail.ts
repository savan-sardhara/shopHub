import { DatePipe } from '@angular/common';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom, finalize, map } from 'rxjs';
import { AdminProduct, AdminSellerDetail, AdminService } from '../../admin.service';
import { apiErrorMessage } from '../../../../core/utils/api-error';
import { PricePipe } from '../../../../shared/ui/price.pipe';
import { ConfirmDialogService } from '../../../../shared/ui/confirm-dialog/confirm-dialog.service';

@Component({
  selector: 'app-admin-seller-detail',
  imports: [RouterLink, PricePipe, DatePipe],
  templateUrl: './admin-seller-detail.html',
})
export class AdminSellerDetailPage {
  private readonly admin = inject(AdminService);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(ConfirmDialogService);

  protected readonly sellerId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('id') ?? '' },
  );

  protected readonly detail = resource({
    params: () => this.sellerId(),
    loader: ({ params: id }) => firstValueFrom(this.admin.getSeller(id)),
  });

  protected readonly seller = computed(() =>
    this.detail.hasValue() ? this.detail.value().seller : null,
  );
  protected readonly products = computed(() =>
    this.detail.hasValue() ? this.detail.value().products : [],
  );
  protected readonly stats = computed(() =>
    this.detail.hasValue()
      ? this.detail.value().stats
      : { total: 0, active: 0, draft: 0, archived: 0, units: 0 },
  );
  protected readonly isLoading = computed(() => this.detail.status() === 'loading');

  protected readonly note = signal('');
  protected readonly savingNote = signal(false);
  protected readonly archivingId = signal<string | null>(null);
  protected readonly message = signal('');
  protected readonly errorMessage = signal('');

  constructor() {
    inject(Title).setTitle('Seller profile · ShopHub Admin');
  }

  protected sendNote(): void {
    const seller = this.seller();
    const note = this.note().trim();
    if (!seller || !note) {
      this.errorMessage.set('Write a short note before sending it.');
      return;
    }

    this.message.set('');
    this.errorMessage.set('');
    this.savingNote.set(true);
    this.admin
      .noteSeller(seller.id, note)
      .pipe(finalize(() => this.savingNote.set(false)))
      .subscribe({
        next: () => {
          this.note.set('');
          this.detail.reload();
          this.message.set('Note sent to the seller.');
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not send this note.'));
        },
      });
  }

  protected async archiveProduct(product: AdminProduct): Promise<void> {
    const confirmed = await this.dialog.confirm({
      title: `Remove ${product.title}?`,
      message:
        'This removes the product from the storefront and archives it. The seller can restore it as a draft later.',
      confirmLabel: 'Remove product',
      cancelLabel: 'Keep listed',
      tone: 'danger',
    });
    if (!confirmed) {
      return;
    }

    this.message.set('');
    this.errorMessage.set('');
    this.archivingId.set(product.id);
    this.admin
      .archiveProduct(product.id)
      .pipe(finalize(() => this.archivingId.set(null)))
      .subscribe({
        next: () => {
          this.detail.reload();
          this.message.set(`${product.title} removed from the storefront.`);
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not remove this product.'));
        },
      });
  }
}
