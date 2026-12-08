import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess } from '../../core/models/api.models';
import {
  Address,
  AddressPayload,
  AuthUser,
  UpdateProfilePayload,
} from '../../core/models/identity.models';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  updateProfile(payload: UpdateProfilePayload): Observable<AuthUser> {
    return this.http
      .patch<ApiSuccess<{ user: AuthUser }>>(`${this.baseUrl}/users/me`, payload)
      .pipe(map((response) => response.data.user));
  }

  getAddresses(): Observable<Address[]> {
    return this.http
      .get<ApiSuccess<Address[]>>(`${this.baseUrl}/users/me/addresses`)
      .pipe(map((response) => response.data));
  }

  createAddress(payload: AddressPayload): Observable<Address> {
    return this.http
      .post<ApiSuccess<Address>>(`${this.baseUrl}/users/me/addresses`, payload)
      .pipe(map((response) => response.data));
  }

  updateAddress(id: string, payload: Partial<AddressPayload>): Observable<Address> {
    return this.http
      .patch<ApiSuccess<Address>>(
        `${this.baseUrl}/users/me/addresses/${encodeURIComponent(id)}`,
        payload,
      )
      .pipe(map((response) => response.data));
  }

  deleteAddress(id: string): Observable<void> {
    return this.http
      .delete<ApiSuccess<{ deleted: boolean }>>(
        `${this.baseUrl}/users/me/addresses/${encodeURIComponent(id)}`,
      )
      .pipe(map(() => undefined));
  }
}
