import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess } from '../../core/models/api.models';
import { environment } from '../../../environments/environment';

export type SellerNotificationKind = 'orders' | 'reviews' | 'returns';

export interface SellerNotificationCounts {
  newOrders: number;
  unansweredReviews: number;
  pendingReturns: number;
}

@Injectable({ providedIn: 'root' })
export class SellerNotificationsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  getCounts(): Observable<SellerNotificationCounts> {
    return this.http
      .get<ApiSuccess<{ counts: SellerNotificationCounts }>>(`${this.baseUrl}/seller/notifications`)
      .pipe(map((response) => response.data.counts));
  }

  markSeen(kind: SellerNotificationKind): Observable<SellerNotificationCounts> {
    return this.http
      .post<ApiSuccess<{ counts: SellerNotificationCounts }>>(
        `${this.baseUrl}/seller/notifications/seen`,
        { kind },
      )
      .pipe(map((response) => response.data.counts));
  }
}
