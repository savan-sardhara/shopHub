import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, resource, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { catchError, firstValueFrom, finalize, of, switchMap, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { SellerProfile } from '../../../core/models/identity.models';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { SellerService } from '../seller.service';

@Component({
  selector: 'app-seller-apply',
  imports: [ReactiveFormsModule, RouterLink, DatePipe],
  templateUrl: './seller-apply.html',
})
export class SellerApplyPage {
  private readonly seller = inject(SellerService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  protected readonly user = this.auth.user;
  protected readonly submitting = signal(false);
  protected readonly message = signal('');
  protected readonly errorMessage = signal('');

  protected readonly form = this.fb.nonNullable.group({
    storeName: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(160)]],
    description: ['', [Validators.maxLength(2000)]],
  });

  protected readonly profile = resource({
    loader: () => {
      const sessionUser = this.auth.user();
      if (!sessionUser?.sellerProfile && sessionUser?.role !== 'seller') {
        return Promise.resolve(null);
      }

      return firstValueFrom(
        this.seller.getMyProfile().pipe(
          catchError((error: unknown) => {
            if (error instanceof HttpErrorResponse && error.status === 404) {
              return of(null);
            }
            return throwError(() => error);
          }),
        ),
      );
    },
    defaultValue: null as SellerProfile | null,
  });

  constructor() {
    inject(Title).setTitle('Apply to sell · ShopHub');

    effect(() => {
      const profile = this.profile.value();
      if (profile?.status === 'rejected' && !this.form.dirty) {
        this.form.patchValue({
          storeName: profile.storeName,
          description: profile.description ?? '',
        });
      }
    });
  }

  protected submit(): void {
    this.message.set('');
    this.errorMessage.set('');

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    this.submitting.set(true);
    this.seller
      .apply({
        storeName: value.storeName,
        description: value.description.trim() || null,
      })
      .pipe(
        switchMap(() => this.auth.refreshSession().pipe(catchError(() => of(null)))),
        finalize(() => this.submitting.set(false)),
      )
      .subscribe({
        next: () => {
          this.form.markAsPristine();
          this.profile.reload();
          this.message.set('Application submitted. We will review your store shortly.');
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not submit your application.'));
        },
      });
  }

  protected checkStatus(): void {
    this.message.set('');
    this.errorMessage.set('');
    this.submitting.set(true);

    this.auth
      .refreshSession()
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (session) => {
          this.profile.reload();
          if (session.user.sellerProfile?.status === 'approved') {
            void this.router.navigate(['/seller']);
            return;
          }
          this.message.set('Your application is still under review.');
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not check your application.'));
        },
      });
  }
}
