import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../core/utils/api-error';

type VerifyState = 'idle' | 'verifying' | 'verified' | 'error';

@Component({
  selector: 'app-verify-email',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './verify-email.html',
})
export class VerifyEmailPage {
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly token = this.route.snapshot.queryParamMap.get('token') || '';

  protected readonly currentUser = this.auth.user;
  protected readonly state = signal<VerifyState>(this.token ? 'verifying' : 'idle');
  protected readonly verifiedEmail = signal('');
  protected readonly verifiedByCurrentUser = computed(() => {
    const current = this.currentUser();
    const verified = this.verifiedEmail();
    return Boolean(current && verified && current.email.toLowerCase() === verified.toLowerCase());
  });
  protected readonly differentUser = computed(
    () => Boolean(this.currentUser()) && !this.verifiedByCurrentUser(),
  );
  protected readonly errorMessage = signal('');
  protected readonly resendMessage = signal('');
  protected readonly resending = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    email: [
      this.route.snapshot.queryParamMap.get('email') || this.auth.user()?.email || '',
      [Validators.required, Validators.email],
    ],
  });

  constructor() {
    inject(Title).setTitle('Verify your email · ShopHub');
    if (this.token) {
      this.verify();
    }
  }

  protected verify(): void {
    this.state.set('verifying');
    this.errorMessage.set('');
    this.auth.verifyEmail(this.token).subscribe({
      next: (result) => {
        this.verifiedEmail.set(result.user?.email ?? '');
        this.state.set('verified');
      },
      error: (error: unknown) => {
        this.state.set('error');
        this.errorMessage.set(
          apiErrorMessage(error, 'This verification link is invalid or has expired.'),
        );
      },
    });
  }

  protected switchAccount(): void {
    const email = this.verifiedEmail();
    this.auth.logout().subscribe({
      next: () => {
        void this.router.navigate(['/login'], { queryParams: { email, verified: '1' } });
      },
    });
  }

  protected resend(): void {
    this.resendMessage.set('');
    this.errorMessage.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.resending.set(true);
    this.auth
      .resendVerification(this.form.getRawValue().email.trim().toLowerCase())
      .pipe(finalize(() => this.resending.set(false)))
      .subscribe({
        next: () => {
          this.resendMessage.set('If that address needs verifying, a fresh link is on its way.');
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not send a new link.'));
        },
      });
  }
}
