import { DatePipe } from '@angular/common';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PaginationMeta } from '../../../core/models/api.models';
import { ReturnRequest, ReturnStatus } from '../../../core/models/return.models';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { ReturnsService } from '../../returns/returns.service';

const emptyMeta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };

const statusOptions: Array<{ label: string; value: ReturnStatus | undefined }> = [
  { label: 'All returns', value: undefined },
  { label: 'Requested', value: 'requested' },
  { label: 'Approved', value: 'approved' },
  { label: 'Rejected', value: 'rejected' },
  { label: 'Refunded', value: 'refunded' },
];

@Component({
  selector: 'app-seller-returns',
  imports: [DatePipe, RouterLink],
  templateUrl: './seller-returns.html',
})
export class SellerReturnsPage {
  private readonly returnsService = inject(ReturnsService);
  private readonly dialog = inject(ConfirmDialogService);

  protected readonly statusOptions = statusOptions;
  protected readonly status = signal<ReturnStatus | undefined>(undefined);
  protected readonly query = signal('');
  protected readonly appliedQuery = signal('');
  protected readonly page = signal(1);
  protected readonly actionId = signal<string | null>(null);
  protected readonly message = signal('');
  protected readonly error = signal('');

  protected readonly filters = computed(() => ({
    status: this.status(),
    q: this.appliedQuery() || undefined,
    page: this.page(),
    limit: 20,
  }));

  protected readonly returns = resource({
    params: () => this.filters(),
    loader: ({ params }) => firstValueFrom(this.returnsService.listSeller(params)),
    defaultValue: { items: [] as ReturnRequest[], meta: emptyMeta },
  });

  protected readonly meta = computed(() => this.returns.value().meta ?? emptyMeta);
  protected readonly isLoading = computed(() => this.returns.status() === 'loading');

  constructor() {
    inject(Title).setTitle('Returns · ShopHub Seller');
  }

  protected selectStatus(value: string): void {
    this.status.set(statusOptions.find((option) => option.value === value)?.value);
    this.page.set(1);
  }

  protected search(): void {
    this.appliedQuery.set(this.query().trim());
    this.page.set(1);
  }

  protected statusTone(status: ReturnStatus): string {
    if (status === 'requested') {
      return 'bg-citrus/60 text-forest';
    }
    if (status === 'approved') {
      return 'bg-forest/10 text-forest';
    }
    if (status === 'rejected') {
      return 'bg-terracotta/10 text-terracotta';
    }
    return 'bg-canvas text-muted';
  }

  protected async approve(item: ReturnRequest): Promise<void> {
    const confirmed = await this.dialog.confirm({
      title: 'Approve this return?',
      message: `The customer will be able to send back ${item.product.title || 'this item'}. You can refund ${this.money(item.refundAmountPaise)} after approving.`,
      confirmLabel: 'Approve return',
    });
    if (!confirmed) {
      return;
    }

    this.actionId.set(item.id);
    this.message.set('');
    this.error.set('');
    this.returnsService.updateSellerStatus(item.id, { status: 'approved' }).subscribe({
      next: () => {
        this.actionId.set(null);
        this.message.set(`${item.returnNumber} approved.`);
        this.returns.reload();
      },
      error: (error: unknown) => {
        this.actionId.set(null);
        this.error.set(apiErrorMessage(error, 'We could not approve this return.'));
      },
    });
  }

  protected async reject(item: ReturnRequest): Promise<void> {
    const note = await this.dialog.requestReason({
      title: 'Decline this return?',
      message: 'The customer will see this note. Be clear and kind.',
      confirmLabel: 'Decline return',
      cancelLabel: 'Keep open',
      tone: 'danger',
      reasonLabel: 'Reason for the customer',
      reasonPlaceholder: 'Explain why this return cannot be accepted.',
      reasonMinLength: 10,
      reasonOptions: [
        'Outside the return window',
        'Item shows signs of use',
        'Wrong item or quantity selected',
      ],
    });
    if (!note) {
      return;
    }

    this.actionId.set(item.id);
    this.message.set('');
    this.error.set('');
    this.returnsService.updateSellerStatus(item.id, { status: 'rejected', note }).subscribe({
      next: () => {
        this.actionId.set(null);
        this.message.set(`${item.returnNumber} declined.`);
        this.returns.reload();
      },
      error: (error: unknown) => {
        this.actionId.set(null);
        this.error.set(apiErrorMessage(error, 'We could not decline this return.'));
      },
    });
  }

  protected async refund(item: ReturnRequest): Promise<void> {
    const confirmed = await this.dialog.confirm({
      title: 'Refund this return?',
      message: this.dialogMessage(item),
      confirmLabel: `Refund ${this.money(item.refundAmountPaise)}`,
    });
    if (!confirmed) {
      return;
    }

    this.actionId.set(item.id);
    this.message.set('');
    this.error.set('');
    this.returnsService.refundSeller(item.id).subscribe({
      next: () => {
        this.actionId.set(null);
        this.message.set(`${item.returnNumber} refunded. Stock has been restored.`);
        this.returns.reload();
      },
      error: (error: unknown) => {
        this.actionId.set(null);
        this.error.set(apiErrorMessage(error, 'We could not process this refund.'));
      },
    });
  }

  protected money(value: number): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(value / 100);
  }

  private dialogMessage(item: ReturnRequest): string {
    return `Refund ${this.money(item.refundAmountPaise)} to the original payment method and restore ${item.quantity} unit${item.quantity === 1 ? '' : 's'} to stock? This cannot be undone.`;
  }

  protected previousPage(): void {
    this.page.set(Math.max(1, this.page() - 1));
  }

  protected nextPage(): void {
    this.page.set(Math.min(this.meta().totalPages || 1, this.page() + 1));
  }
}
