import { DatePipe } from '@angular/common';
import { Component, effect, inject, resource, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { catchError, firstValueFrom, finalize, of, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { SellerProfileUpdatePayload } from '../../../core/models/identity.models';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { SellerService } from '../seller.service';

const nullable = (value: string): string | null => (value.trim() === '' ? null : value.trim());

@Component({
  selector: 'app-seller-settings',
  imports: [DatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './seller-settings.html',
})
export class SellerSettingsPage {
  private readonly seller = inject(SellerService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  protected readonly saving = signal(false);
  protected readonly message = signal('');
  protected readonly errorMessage = signal('');

  protected readonly form = this.fb.nonNullable.group({
    storeName: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(160)]],
    description: ['', [Validators.maxLength(2000)]],
    supportEmail: ['', [Validators.email, Validators.maxLength(254)]],
    supportPhone: ['', [Validators.maxLength(20)]],
    orderProcessingDays: [2, [Validators.required, Validators.min(1), Validators.max(14)]],
    returnWindowDays: [7, [Validators.required, Validators.min(0), Validators.max(60)]],
    shippingPolicy: ['', [Validators.maxLength(3000)]],
    returnPolicy: ['', [Validators.maxLength(3000)]],
    notifyNewOrders: [true],
    notifyLowStock: [true],
  });

  protected readonly profile = resource({
    loader: () => firstValueFrom(this.seller.getMyProfile()),
  });

  constructor() {
    inject(Title).setTitle('Store settings · ShopHub Seller');

    effect(() => {
      const profile = this.profile.value();
      if (!profile || !this.form.pristine) {
        return;
      }

      this.form.patchValue({
        storeName: profile.storeName,
        description: profile.description ?? '',
        supportEmail: profile.supportEmail ?? '',
        supportPhone: profile.supportPhone ?? '',
        orderProcessingDays: profile.orderProcessingDays,
        returnWindowDays: profile.returnWindowDays,
        shippingPolicy: profile.shippingPolicy ?? '',
        returnPolicy: profile.returnPolicy ?? '',
        notifyNewOrders: profile.notifyNewOrders,
        notifyLowStock: profile.notifyLowStock,
      });
      this.form.markAsPristine();
    });
  }

  protected save(): void {
    this.message.set('');
    this.errorMessage.set('');

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Check the highlighted fields before saving.');
      return;
    }

    const value = this.form.getRawValue();
    const payload: SellerProfileUpdatePayload = {
      storeName: value.storeName.trim(),
      description: nullable(value.description),
      supportEmail: nullable(value.supportEmail)?.toLowerCase() ?? null,
      supportPhone: nullable(value.supportPhone),
      orderProcessingDays: Math.round(value.orderProcessingDays),
      returnWindowDays: Math.round(value.returnWindowDays),
      shippingPolicy: nullable(value.shippingPolicy),
      returnPolicy: nullable(value.returnPolicy),
      notifyNewOrders: value.notifyNewOrders,
      notifyLowStock: value.notifyLowStock,
    };

    this.saving.set(true);
    this.seller
      .updateMyProfile(payload)
      .pipe(
        switchMap(() => this.auth.refreshSession().pipe(catchError(() => of(null)))),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: () => {
          this.form.markAsPristine();
          this.profile.reload();
          this.message.set('Store settings saved.');
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not save your store settings.'));
        },
      });
  }
}
