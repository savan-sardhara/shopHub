import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { map, Observable, tap, finalize } from 'rxjs';
import { ApiSuccess } from '../../core/models/api.models';
import { AddCartItemPayload, Cart } from '../../core/models/cart.models';
import { environment } from '../../../environments/environment';

const emptyCart = (thresholdPaise = 200000): Cart => ({
  id: null,
  items: [],
  itemCount: 0,
  hasUnavailable: false,
  subtotalPaise: 0,
  shippingPaise: 0,
  totalPaise: 0,
  currency: 'INR',
  freeShippingThresholdPaise: thresholdPaise,
  freeShippingRemainingPaise: thresholdPaise,
  updatedAt: null,
});

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/cart`;
  private readonly cartState = signal<Cart | null>(null);
  private readonly loadingState = signal(false);
  private readonly errorState = signal('');
  private loadedOnce = false;
  private refreshQueued = false;

  readonly cart = this.cartState.asReadonly();
  readonly itemCount = computed(() => this.cartState()?.itemCount ?? 0);
  readonly loading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly isEmpty = computed(() => (this.cartState()?.items.length ?? 0) === 0);

  ensureLoaded(): void {
    if (this.loadedOnce || this.loadingState()) {
      return;
    }
    this.fetchCart().subscribe({
      next: () => undefined,
      error: () => undefined,
    });
  }

  refresh(): void {
    if (this.loadingState()) {
      this.refreshQueued = true;
      return;
    }
    this.fetchCart().subscribe({
      next: () => undefined,
      error: () => undefined,
    });
  }

  addItem(payload: AddCartItemPayload): Observable<Cart> {
    return this.http
      .post<ApiSuccess<{ cart: Cart }>>(`${this.baseUrl}/items`, payload, {
        withCredentials: true,
      })
      .pipe(
        map((response) => response.data.cart),
        tap({ next: (cart) => this.applyCart(cart) }),
      );
  }

  updateItem(itemId: string, quantity: number): Observable<Cart> {
    return this.http
      .patch<ApiSuccess<{ cart: Cart }>>(
        `${this.baseUrl}/items/${encodeURIComponent(itemId)}`,
        { quantity },
        { withCredentials: true },
      )
      .pipe(
        map((response) => response.data.cart),
        tap({ next: (cart) => this.applyCart(cart) }),
      );
  }

  removeItem(itemId: string): Observable<Cart> {
    return this.http
      .delete<ApiSuccess<{ cart: Cart }>>(`${this.baseUrl}/items/${encodeURIComponent(itemId)}`, {
        withCredentials: true,
      })
      .pipe(
        map((response) => response.data.cart),
        tap({ next: (cart) => this.applyCart(cart) }),
      );
  }

  clear(): Observable<Cart> {
    return this.http
      .delete<ApiSuccess<{ cart: Cart }>>(this.baseUrl, { withCredentials: true })
      .pipe(
        map((response) => response.data.cart),
        tap({ next: (cart) => this.applyCart(cart) }),
      );
  }

  markCheckedOut(): void {
    this.applyCart(emptyCart(this.cartState()?.freeShippingThresholdPaise));
  }

  private fetchCart(): Observable<Cart> {
    this.loadingState.set(true);
    this.errorState.set('');

    return this.http.get<ApiSuccess<{ cart: Cart }>>(this.baseUrl, { withCredentials: true }).pipe(
      map((response) => response.data.cart),
      tap({
        next: (cart) => this.applyCart(cart),
        error: () => {
          this.loadingState.set(false);
          this.errorState.set('We could not load your bag.');
        },
        finalize: () => {
          this.loadingState.set(false);
          if (this.refreshQueued) {
            this.refreshQueued = false;
            this.refresh();
          }
        },
      }),
    );
  }

  private applyCart(cart: Cart): void {
    this.cartState.set(cart);
    this.loadedOnce = true;
    this.loadingState.set(false);
    this.errorState.set('');
  }
}
