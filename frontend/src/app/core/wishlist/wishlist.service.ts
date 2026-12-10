import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { ProductSummary } from '../models/catalog.models';

const STORAGE_KEY = 'shophub_wishlist';
const MAX_ITEMS = 100;

@Injectable({ providedIn: 'root' })
export class WishlistService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly itemsState = signal<ProductSummary[]>(this.readStoredItems());

  readonly items = this.itemsState.asReadonly();
  readonly count = computed(() => this.itemsState().length);

  has(productId: string): boolean {
    return this.itemsState().some((item) => item.id === productId);
  }

  toggle(product: ProductSummary): boolean {
    const exists = this.has(product.id);
    this.itemsState.update((items) =>
      exists
        ? items.filter((item) => item.id !== product.id)
        : [{ ...product }, ...items].slice(0, MAX_ITEMS),
    );
    this.persist();
    return !exists;
  }

  remove(productId: string): void {
    this.itemsState.update((items) => items.filter((item) => item.id !== productId));
    this.persist();
  }

  private readStoredItems(): ProductSummary[] {
    if (!isPlatformBrowser(this.platformId)) {
      return [];
    }

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as ProductSummary[]).slice(0, MAX_ITEMS) : [];
    } catch {
      return [];
    }
  }

  private persist(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.itemsState()));
    } catch {
      // Storage may be unavailable in private browsing; the in-memory list still works.
    }
  }
}
