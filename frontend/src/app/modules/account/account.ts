import { Component, computed, inject, resource, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom, finalize } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { Address } from '../../core/models/identity.models';
import { apiErrorMessage } from '../../core/utils/api-error';
import { AccountService } from './account.service';

@Component({
  selector: 'app-account',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './account.html',
})
export class AccountPage {
  private readonly auth = inject(AuthService);
  private readonly account = inject(AccountService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  protected readonly user = this.auth.user;
  protected readonly sellerProfile = computed(() => this.user()?.sellerProfile ?? null);
  protected readonly showAddressForm = signal(false);
  protected readonly editingAddressId = signal<string | null>(null);
  protected readonly savingProfile = signal(false);
  protected readonly savingAddress = signal(false);
  protected readonly profileMessage = signal('');
  protected readonly profileError = signal('');
  protected readonly addressMessage = signal('');
  protected readonly addressError = signal('');

  protected readonly profileForm = this.fb.nonNullable.group({
    fullName: [this.user()?.fullName ?? '', [Validators.required, Validators.minLength(2)]],
    phone: [this.user()?.phone ?? ''],
  });

  protected readonly addressForm = this.fb.nonNullable.group({
    label: ['Home', [Validators.required]],
    fullName: [this.user()?.fullName ?? '', [Validators.required, Validators.minLength(2)]],
    phone: [this.user()?.phone ?? '', [Validators.required]],
    line1: ['', [Validators.required, Validators.minLength(3)]],
    line2: [''],
    city: ['', [Validators.required]],
    state: ['', [Validators.required]],
    postalCode: ['', [Validators.required, Validators.pattern(/^[1-9][0-9]{5}$/)]],
  });

  protected readonly addresses = resource({
    loader: () => firstValueFrom(this.account.getAddresses()),
    defaultValue: [] as Address[],
  });

  constructor() {
    inject(Title).setTitle('Your account · ShopHub');
  }

  protected saveProfile(): void {
    this.profileMessage.set('');
    this.profileError.set('');

    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    const value = this.profileForm.getRawValue();
    this.savingProfile.set(true);
    this.account
      .updateProfile({
        fullName: value.fullName,
        phone: value.phone.trim() || null,
      })
      .pipe(finalize(() => this.savingProfile.set(false)))
      .subscribe({
        next: (user) => {
          this.auth.setUser(user);
          this.profileMessage.set('Profile updated.');
        },
        error: (error: unknown) => {
          this.profileError.set(apiErrorMessage(error, 'We could not update your profile.'));
        },
      });
  }

  protected openNewAddress(): void {
    this.editingAddressId.set(null);
    this.addressError.set('');
    this.addressMessage.set('');
    this.addressForm.reset({
      label: 'Home',
      fullName: this.user()?.fullName ?? '',
      phone: this.user()?.phone ?? '',
      line1: '',
      line2: '',
      city: '',
      state: '',
      postalCode: '',
    });
    this.showAddressForm.set(true);
  }

  protected editAddress(address: Address): void {
    this.editingAddressId.set(address.id);
    this.addressError.set('');
    this.addressMessage.set('');
    this.addressForm.reset({
      label: address.label,
      fullName: address.fullName,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2 ?? '',
      city: address.city,
      state: address.state,
      postalCode: address.postalCode,
    });
    this.showAddressForm.set(true);
  }

  protected cancelAddress(): void {
    this.showAddressForm.set(false);
    this.editingAddressId.set(null);
  }

  protected saveAddress(): void {
    this.addressError.set('');
    this.addressMessage.set('');

    if (this.addressForm.invalid) {
      this.addressForm.markAllAsTouched();
      return;
    }

    const value = this.addressForm.getRawValue();
    const payload = {
      label: value.label.trim() || 'Home',
      fullName: value.fullName,
      phone: value.phone,
      line1: value.line1,
      line2: value.line2.trim() || null,
      city: value.city,
      state: value.state,
      postalCode: value.postalCode,
      country: 'IN',
    };

    const editingId = this.editingAddressId();
    this.savingAddress.set(true);
    const request = editingId
      ? this.account.updateAddress(editingId, payload)
      : this.account.createAddress(payload);

    request.pipe(finalize(() => this.savingAddress.set(false))).subscribe({
      next: () => {
        this.addresses.reload();
        this.addressMessage.set(editingId ? 'Address updated.' : 'Address added.');
        this.cancelAddress();
      },
      error: (error: unknown) => {
        this.addressError.set(apiErrorMessage(error, 'We could not save this address.'));
      },
    });
  }

  protected setDefault(address: Address): void {
    if (address.isDefault) {
      return;
    }
    this.addressError.set('');
    this.account.updateAddress(address.id, { isDefault: true }).subscribe({
      next: () => {
        this.addresses.reload();
        this.addressMessage.set('Default address updated.');
      },
      error: (error: unknown) => {
        this.addressError.set(apiErrorMessage(error, 'We could not update the default address.'));
      },
    });
  }

  protected deleteAddress(address: Address): void {
    const confirmed = window.confirm(`Remove the ${address.label} address?`);
    if (!confirmed) {
      return;
    }

    this.addressError.set('');
    this.account.deleteAddress(address.id).subscribe({
      next: () => {
        this.addresses.reload();
        this.addressMessage.set('Address removed.');
      },
      error: (error: unknown) => {
        this.addressError.set(apiErrorMessage(error, 'We could not remove this address.'));
      },
    });
  }

  protected logout(): void {
    this.auth.logout().subscribe(() => void this.router.navigate(['/']));
  }
}
