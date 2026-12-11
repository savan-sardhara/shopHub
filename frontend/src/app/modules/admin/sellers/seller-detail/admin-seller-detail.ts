import { DatePipe } from '@angular/common';
import { Component, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom, finalize, map } from 'rxjs';
import { AdminProduct, AdminService } from '../../admin.service';
import { SellerMessage } from '../../../../core/models/identity.models';
import { apiErrorMessage } from '../../../../core/utils/api-error';
import { PricePipe } from '../../../../shared/ui/price.pipe';
import { ConfirmDialogService } from '../../../../shared/ui/confirm-dialog/confirm-dialog.service';

const PRODUCT_PAGE_SIZE = 10;
const emptyMeta = { page: 1, limit: PRODUCT_PAGE_SIZE, total: 0, totalPages: 0 };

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
  protected readonly stats = computed(() =>
    this.detail.hasValue()
      ? this.detail.value().stats
      : { total: 0, active: 0, draft: 0, archived: 0, units: 0 },
  );
  protected readonly isLoading = computed(() => this.detail.status() === 'loading');

  protected readonly productPage = linkedSignal({
    source: () => this.sellerId(),
    computation: () => 1,
  });
  protected readonly productsResource = resource({
    params: () => ({ id: this.sellerId(), page: this.productPage() }),
    loader: ({ params }) =>
      firstValueFrom(
        this.admin.listProducts({
          sellerId: params.id,
          page: params.page,
          limit: PRODUCT_PAGE_SIZE,
        }),
      ),
    defaultValue: { items: [] as AdminProduct[], meta: emptyMeta },
  });
  protected readonly products = computed(() => this.productsResource.value().items);
  protected readonly productMeta = computed(() => this.productsResource.value().meta ?? emptyMeta);
  protected readonly productsLoading = computed(() => this.productsResource.status() === 'loading');

  protected readonly messages = resource({
    params: () => (this.seller()?.status === 'approved' ? this.sellerId() : null),
    loader: ({ params: id }) =>
      id
        ? firstValueFrom(this.admin.getSellerMessages(id))
        : Promise.resolve([] as SellerMessage[]),
    defaultValue: [] as SellerMessage[],
  });
  protected readonly messagesList = computed(() =>
    this.messages.hasValue() ? this.messages.value() : [],
  );

  protected readonly messageBody = signal('');
  protected readonly sendingMessage = signal(false);
  protected readonly archivingId = signal<string | null>(null);
  protected readonly feedback = signal('');
  protected readonly errorMessage = signal('');

  constructor() {
    inject(Title).setTitle('Seller store · ShopHub Admin');
  }

  protected sendMessage(): void {
    const seller = this.seller();
    const body = this.messageBody().trim();
    if (!seller) {
      return;
    }
    if (body.length < 2) {
      this.errorMessage.set('Write a short message before sending it.');
      return;
    }

    this.feedback.set('');
    this.errorMessage.set('');
    this.sendingMessage.set(true);
    this.admin
      .sendSellerMessage(seller.id, body)
      .pipe(finalize(() => this.sendingMessage.set(false)))
      .subscribe({
        next: () => {
          this.messageBody.set('');
          this.messages.reload();
          this.feedback.set('Message sent to the seller.');
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not send this message.'));
        },
      });
  }

  protected previousProductPage(): void {
    this.productPage.set(Math.max(1, this.productPage() - 1));
  }

  protected nextProductPage(): void {
    this.productPage.set(Math.min(this.productMeta().totalPages || 1, this.productPage() + 1));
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

    this.feedback.set('');
    this.errorMessage.set('');
    this.archivingId.set(product.id);
    this.admin
      .archiveProduct(product.id)
      .pipe(finalize(() => this.archivingId.set(null)))
      .subscribe({
        next: () => {
          this.detail.reload();
          this.productsResource.reload();
          this.feedback.set(`${product.title} removed from the storefront.`);
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not remove this product.'));
        },
      });
  }
}
