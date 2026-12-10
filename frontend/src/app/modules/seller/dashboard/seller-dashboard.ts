import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, effect, inject, resource, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { catchError, firstValueFrom, finalize, of, switchMap, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { SellerProfile } from '../../../core/models/identity.models';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { PricePipe } from '../../../shared/ui/price.pipe';
import { SellerOrdersService } from '../orders/seller-orders.service';
import { SellerProductsService } from '../products/seller-products.service';
import { SellerService } from '../seller.service';

@Component({
  selector: 'app-seller-dashboard',
  imports: [DatePipe, PricePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './seller-dashboard.html',
})
export class SellerDashboardPage {
  private readonly seller = inject(SellerService);
  private readonly sellerProducts = inject(SellerProductsService);
  private readonly sellerOrders = inject(SellerOrdersService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  protected readonly user = this.auth.user;
  protected readonly saving = signal(false);
  protected readonly message = signal('');
  protected readonly errorMessage = signal('');

  protected readonly form = this.fb.nonNullable.group({
    storeName: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(160)]],
    description: ['', [Validators.maxLength(2000)]],
  });

  protected readonly profile = resource({
    loader: () =>
      firstValueFrom(
        this.seller.getMyProfile().pipe(
          catchError((error: unknown) => {
            if (error instanceof HttpErrorResponse && error.status === 404) {
              return of(null);
            }
            return throwError(() => error);
          }),
        ),
      ),
    defaultValue: null as SellerProfile | null,
  });

  protected readonly productStats = resource({
    loader: () => firstValueFrom(this.sellerProducts.getStats()),
  });

  protected readonly orderStats = resource({
    loader: () => firstValueFrom(this.sellerOrders.getStats()),
  });

  constructor() {
    inject(Title).setTitle('Seller centre · ShopHub');

    effect(() => {
      const profile = this.profile.value();
      if (profile && this.form.pristine) {
        this.form.patchValue({
          storeName: profile.storeName,
          description: profile.description ?? '',
        });
      }
    });
  }

  protected save(): void {
    this.message.set('');
    this.errorMessage.set('');

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    this.saving.set(true);
    this.seller
      .updateMyProfile({
        storeName: value.storeName,
        description: value.description.trim() || null,
      })
      .pipe(
        switchMap(() => this.auth.refreshSession().pipe(catchError(() => of(null)))),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: () => {
          this.form.markAsPristine();
          this.profile.reload();
          this.message.set('Store details updated.');
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not update your store.'));
        },
      });
  }
}
