import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, firstValueFrom } from 'rxjs';
import { CartItem } from '../../../core/models/cart.models';
import { Address } from '../../../core/models/identity.models';
import { calculateTotals } from '../../../core/utils/pricing';
import {
  RazorpayCheckoutDismissed,
  RazorpayCheckoutService,
} from '../../../core/payments/razorpay-checkout.service';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { PricePipe } from '../../../shared/ui/price.pipe';
import { AccountService } from '../../account/account.service';
import { OrdersService } from '../../orders/orders.service';
import { CartService } from '../cart.service';

@Component({
  selector: 'app-checkout',
  imports: [ReactiveFormsModule, RouterLink, PricePipe],
  templateUrl: './checkout.html',
})
export class CheckoutPage {
  private readonly cartService = inject(CartService);
  private readonly account = inject(AccountService);
  private readonly orders = inject(OrdersService);
  private readonly razorpay = inject(RazorpayCheckoutService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  protected readonly cart = this.cartService.cart;
  protected readonly loadingCart = this.cartService.loading;
  protected readonly buyProductId = computed(() => this.queryParams().get('buy'));
  protected readonly isBuyNow = computed(() => Boolean(this.buyProductId()));
  protected readonly selectedItems = computed<CartItem[]>(() => {
    const bag = this.cart();
    if (!bag) {
      return [];
    }
    const productId = this.buyProductId();
    return productId ? bag.items.filter((item) => item.productId === productId) : bag.items;
  });
  protected readonly selectedItemCount = computed(() =>
    this.selectedItems().reduce((total, item) => total + item.quantity, 0),
  );
  protected readonly selectedSubtotal = computed(() =>
    this.selectedItems().reduce((total, item) => total + item.lineTotalPaise, 0),
  );
  protected readonly selectedTotals = computed(() => calculateTotals(this.selectedSubtotal()));
  protected readonly addresses = signal<Address[]>([]);
  protected readonly loadingAddresses = signal(true);
  protected readonly addressLoadError = signal('');
  protected readonly selectedAddressId = signal<string | null>(null);
  protected readonly showAddressForm = signal(false);
  protected readonly savingAddress = signal(false);
  protected readonly addressError = signal('');
  protected readonly placingOrder = signal(false);
  protected readonly orderError = signal('');
  protected readonly hasUnavailable = computed(() =>
    this.selectedItems().some((item) => !item.available),
  );

  protected readonly addressForm = this.fb.nonNullable.group({
    label: ['Home', [Validators.required]],
    fullName: ['', [Validators.required, Validators.minLength(2)]],
    phone: ['', [Validators.required]],
    line1: ['', [Validators.required, Validators.minLength(3)]],
    line2: [''],
    city: ['', [Validators.required]],
    state: ['', [Validators.required]],
    postalCode: ['', [Validators.required, Validators.pattern(/^[1-9][0-9]{5}$/)]],
  });

  protected readonly canPlaceOrder = computed(
    () =>
      !this.placingOrder() &&
      !this.hasUnavailable() &&
      this.selectedItemCount() > 0 &&
      this.selectedAddressId() !== null,
  );

  constructor() {
    inject(Title).setTitle('Checkout · ShopHub');
    this.cartService.ensureLoaded();
    this.loadAddresses();

    effect(() => {
      const addresses = this.addresses();
      const selected = this.selectedAddressId();
      if (selected && addresses.some((address) => address.id === selected)) {
        return;
      }
      const preferred = addresses.find((address) => address.isDefault) || addresses[0];
      this.selectedAddressId.set(preferred?.id ?? null);
    });
  }

  protected selectAddress(id: string): void {
    this.selectedAddressId.set(id);
  }

  protected openAddressForm(): void {
    this.addressError.set('');
    this.addressForm.reset({
      label: 'Home',
      fullName: '',
      phone: '',
      line1: '',
      line2: '',
      city: '',
      state: '',
      postalCode: '',
    });
    this.showAddressForm.set(true);
  }

  protected cancelAddressForm(): void {
    this.showAddressForm.set(false);
    this.addressError.set('');
  }

  protected saveAddress(): void {
    this.addressError.set('');
    if (this.addressForm.invalid) {
      this.addressForm.markAllAsTouched();
      return;
    }

    const value = this.addressForm.getRawValue();
    this.savingAddress.set(true);
    this.account
      .createAddress({
        label: value.label.trim() || 'Home',
        fullName: value.fullName,
        phone: value.phone,
        line1: value.line1,
        line2: value.line2.trim() || null,
        city: value.city,
        state: value.state,
        postalCode: value.postalCode,
        country: 'IN',
      })
      .pipe(finalize(() => this.savingAddress.set(false)))
      .subscribe({
        next: (address) => {
          this.addresses.update((items) => [...items, address]);
          this.selectedAddressId.set(address.id);
          this.showAddressForm.set(false);
        },
        error: (error: unknown) => {
          this.addressError.set(apiErrorMessage(error, 'We could not save this address.'));
        },
      });
  }

  protected async placeOrder(): Promise<void> {
    const addressId = this.selectedAddressId();
    if (!addressId || !this.canPlaceOrder()) {
      return;
    }

    this.orderError.set('');
    this.placingOrder.set(true);
    let orderId: string | null = null;

    try {
      const selectedItems = this.selectedItems();
      const itemIds = this.isBuyNow() ? selectedItems.map((item) => item.id) : undefined;
      const result = await firstValueFrom(this.orders.createOrder({ addressId, itemIds }));
      orderId = result.order.id;
      this.cartService.refresh();

      if (!result.payment) {
        await this.router.navigate(['/orders', result.order.id], {
          queryParams: { placed: '1' },
        });
        return;
      }

      const payment = await this.razorpay.open(result.payment);
      const order = await firstValueFrom(
        this.orders.verifyPayment({
          razorpayOrderId: payment.razorpay_order_id,
          razorpayPaymentId: payment.razorpay_payment_id,
          razorpaySignature: payment.razorpay_signature,
        }),
      );

      await this.router.navigate(['/orders', order.id], { queryParams: { placed: '1' } });
    } catch (error) {
      if (orderId) {
        await this.router.navigate(['/orders', orderId], {
          queryParams: {
            payment: error instanceof RazorpayCheckoutDismissed ? 'pending' : 'failed',
          },
        });
        return;
      }
      this.cartService.refresh();
      this.orderError.set(apiErrorMessage(error, 'We could not place your order.'));
    } finally {
      this.placingOrder.set(false);
    }
  }

  protected reloadAddresses(): void {
    this.loadAddresses();
  }

  private loadAddresses(): void {
    this.loadingAddresses.set(true);
    this.addressLoadError.set('');
    this.account
      .getAddresses()
      .pipe(finalize(() => this.loadingAddresses.set(false)))
      .subscribe({
        next: (addresses) => {
          this.addresses.set(addresses);
          if (addresses.length === 0) {
            this.showAddressForm.set(true);
          }
        },
        error: (error: unknown) => {
          this.addressLoadError.set(
            apiErrorMessage(error, 'We could not load your delivery addresses.'),
          );
        },
      });
  }
}
