import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess } from '../../core/models/api.models';
import {
  SellerApplicationPayload,
  SellerMessage,
  SellerProfile,
  SellerProfileUpdatePayload,
} from '../../core/models/identity.models';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SellerService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  apply(payload: SellerApplicationPayload): Observable<SellerProfile> {
    return this.http
      .post<ApiSuccess<{ sellerProfile: SellerProfile }>>(`${this.baseUrl}/sellers/apply`, payload)
      .pipe(map((response) => response.data.sellerProfile));
  }

  getMyProfile(): Observable<SellerProfile> {
    return this.http
      .get<ApiSuccess<{ sellerProfile: SellerProfile }>>(`${this.baseUrl}/sellers/me`)
      .pipe(map((response) => response.data.sellerProfile));
  }

  updateMyProfile(payload: SellerProfileUpdatePayload): Observable<SellerProfile> {
    return this.http
      .patch<ApiSuccess<{ sellerProfile: SellerProfile }>>(`${this.baseUrl}/sellers/me`, payload)
      .pipe(map((response) => response.data.sellerProfile));
  }

  getMessages(): Observable<SellerMessage[]> {
    return this.http
      .get<ApiSuccess<{ messages: SellerMessage[] }>>(`${this.baseUrl}/sellers/me/messages`)
      .pipe(map((response) => response.data.messages));
  }

  sendMessage(body: string): Observable<SellerMessage> {
    return this.http
      .post<ApiSuccess<{ message: SellerMessage }>>(`${this.baseUrl}/sellers/me/messages`, {
        body,
      })
      .pipe(map((response) => response.data.message));
  }
}
