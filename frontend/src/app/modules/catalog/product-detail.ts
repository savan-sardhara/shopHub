import { Component, computed, effect, inject, linkedSignal, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, firstValueFrom, map } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/utils/api-error';
import { WishlistService } from '../../core/wishlist/wishlist.service';
import { ConfirmDialogService } from '../../shared/ui/confirm-dialog/confirm-dialog.service';
import { PricePipe } from '../../shared/ui/price.pipe';
import { ProductCard } from '../../shared/ui/product-card/product-card';
import { CartService } from '../cart/cart.service';
import { ProductReviews } from '../reviews/product-reviews';
import { ReportsService } from '../reports/reports.service';
import { CatalogService } from './catalog.service';

@Component({
  selector: 'app-product-detail',
  imports: [RouterLink, PricePipe, ProductCard, ProductReviews],
  templateUrl: './product-detail.html',
  styleUrl: './product-detail.css',
})
export class ProductDetailPage {
  private readonly catalog = inject(CatalogService);
  private readonly cart = inject(CartService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(ConfirmDialogService);
  private readonly reports = inject(ReportsService);
  protected readonly wishlist = inject(WishlistService);

  private readonly slug = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('slug') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('slug') ?? '' },
  );

  protected readonly detail = resource({
    params: () => this.slug(),
    loader: ({ params: slug }) => firstValueFrom(this.catalog.getProduct(slug)),
  });

  protected readonly product = computed(() =>
    this.detail.hasValue() ? this.detail.value().product : undefined,
  );
  protected readonly related = computed(() =>
    this.detail.hasValue() ? this.detail.value().related : [],
  );
  protected readonly isLoading = computed(() => this.detail.status() === 'loading');
  protected readonly hasError = computed(() => this.detail.status() === 'error');

  protected readonly selectedImageIndex = linkedSignal({
    source: () => this.product()?.id,
    computation: () => 0,
  });

  protected readonly selectedImage = computed(() => {
    const images = this.product()?.images ?? [];
    return images[this.selectedImageIndex()] ?? images[0] ?? null;
  });

  protected readonly stockLabel = computed(() => {
    const item = this.product();
    if (!item) {
      return '';
    }
    if (!item.inStock) {
      return 'Out of stock';
    }
    if (item.stockQuantity <= 3) {
      return `Only ${item.stockQuantity} left`;
    }
    return 'In stock';
  });

  protected readonly quantity = signal(1);
  protected readonly adding = signal(false);
  protected readonly buyingNow = signal(false);
  protected readonly added = signal(false);
  protected readonly cartError = signal('');
  protected readonly reporting = signal(false);
  protected readonly reportMessage = signal('');
  protected readonly reportError = signal('');
  protected readonly maxQuantity = computed(() => Math.min(10, this.product()?.stockQuantity ?? 0));

  constructor() {
    effect(() => {
      const item = this.product();
      if (!item) {
        if (this.detail.hasValue()) {
          return;
        }
        if (this.detail.status() === 'error') {
          this.title.setTitle('Piece unavailable · ShopHub');
          this.meta.updateTag({
            name: 'description',
            content: 'This piece could not be found in the ShopHub collection.',
          });
        }
        return;
      }
      this.title.setTitle(`${item.title} · ${item.brand} · ShopHub`);
      this.meta.updateTag({
        name: 'description',
        content: item.description.slice(0, 160),
      });
    });

    effect(() => {
      const productId = this.product()?.id;
      if (!productId) {
        return;
      }
      this.quantity.set(1);
      this.added.set(false);
      this.cartError.set('');
    });
  }

  protected selectImage(index: number): void {
    this.selectedImageIndex.set(index);
  }

  protected decreaseQuantity(): void {
    this.added.set(false);
    this.quantity.update((value) => Math.max(1, value - 1));
  }

  protected increaseQuantity(): void {
    this.added.set(false);
    this.quantity.update((value) => Math.min(this.maxQuantity(), value + 1));
  }

  protected addToBag(): void {
    const item = this.product();
    if (!item || !item.inStock || this.adding() || this.buyingNow()) {
      return;
    }

    this.adding.set(true);
    this.added.set(false);
    this.cartError.set('');
    this.cart
      .addItem({ productId: item.id, quantity: this.quantity() })
      .pipe(finalize(() => this.adding.set(false)))
      .subscribe({
        next: () => this.added.set(true),
        error: (error: unknown) => {
          this.cartError.set(apiErrorMessage(error, 'We could not add this piece to your bag.'));
        },
      });
  }

  protected buyNow(): void {
    const item = this.product();
    if (!item || !item.inStock || this.adding() || this.buyingNow()) {
      return;
    }

    this.buyingNow.set(true);
    this.added.set(false);
    this.cartError.set('');
    this.cart
      .addItem({ productId: item.id, quantity: this.quantity() })
      .pipe(finalize(() => this.buyingNow.set(false)))
      .subscribe({
        next: () => {
          void this.router.navigate(['/checkout'], { queryParams: { buy: item.id } });
        },
        error: (error: unknown) => {
          this.cartError.set(apiErrorMessage(error, 'We could not start this purchase.'));
        },
      });
  }

  protected async reportProduct(): Promise<void> {
    const item = this.product();
    if (!item || this.reporting()) {
      return;
    }
    if (!this.auth.user()) {
      await this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }

    const details = await this.dialog.requestReason({
      title: `Report ${item.title}?`,
      message:
        'This report goes to the seller and ShopHub admins. Use it for unsafe, misleading or prohibited listings.',
      reasonLabel: 'What is wrong with this listing?',
      reasonPlaceholder: 'Describe the issue in a sentence or two.',
      reasonMinLength: 10,
      reasonOptions: [
        'Counterfeit or fake product',
        'Prohibited or unsafe item',
        'Misleading description or image',
        'Wrong category',
        'Damaged or not as described',
      ],
      confirmLabel: 'Submit report',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!details) {
      return;
    }

    this.reporting.set(true);
    this.reportMessage.set('');
    this.reportError.set('');
    this.reports
      .createReport(item.slug, { reason: 'other', details })
      .pipe(finalize(() => this.reporting.set(false)))
      .subscribe({
        next: () => {
          this.reportMessage.set('Report submitted. Seller and ShopHub admins can review it.');
        },
        error: (error: unknown) => {
          this.reportError.set(apiErrorMessage(error, 'We could not submit this report.'));
        },
      });
  }

  protected toggleWishlist(): void {
    const item = this.product();
    if (item) {
      this.wishlist.toggle(item);
    }
  }
}
