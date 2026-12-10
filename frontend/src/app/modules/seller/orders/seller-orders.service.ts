import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess, PaginationMeta } from '../../../core/models/api.models';
import {
  SellerOrderDetail,
  SellerOrderListFilters,
  SellerOrderListResult,
  SellerOrderStats,
  SellerOrderSummary,
  SellerPaymentListFilters,
  SellerPaymentListResult,
  SellerRefundListFilters,
  SellerRefundListResult,
} from '../../../core/models/seller-order.models';
import { environment } from '../../../../environments/environment';

const emptyMeta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };

@Injectable({ providedIn: 'root' })
export class SellerOrdersService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  list(filters: SellerOrderListFilters = {}): Observable<SellerOrderListResult> {
    let params = new HttpParams();
    if (filters.status) {
      params = params.set('status', filters.status);
    }
    if (filters.q) {
      params = params.set('q', filters.q);
    }
    params = params.set('page', filters.page ?? 1).set('limit', filters.limit ?? 20);

    return this.http
      .get<ApiSuccess<SellerOrderSummary[]>>(`${this.baseUrl}/seller/orders`, { params })
      .pipe(
        map((response) => ({
          items: response.data,
          meta: response.meta ?? emptyMeta,
        })),
      );
  }

  get(id: string): Observable<SellerOrderDetail> {
    return this.http
      .get<ApiSuccess<{ order: SellerOrderDetail }>>(
        `${this.baseUrl}/seller/orders/${encodeURIComponent(id)}`,
      )
      .pipe(map((response) => response.data.order));
  }

  getStats(): Observable<SellerOrderStats> {
    return this.http
      .get<ApiSuccess<{ stats: SellerOrderStats }>>(`${this.baseUrl}/seller/orders/stats`)
      .pipe(map((response) => response.data.stats));
  }

  updateStatus(
    id: string,
    status: 'confirmed' | 'packed' | 'shipped' | 'delivered',
    note?: string,
  ): Observable<SellerOrderDetail> {
    return this.http
      .patch<ApiSuccess<{ order: SellerOrderDetail }>>(
        `${this.baseUrl}/seller/orders/${encodeURIComponent(id)}/status`,
        { status, note },
      )
      .pipe(map((response) => response.data.order));
  }

  refund(id: string, reason: string): Observable<SellerOrderDetail> {
    return this.http
      .post<ApiSuccess<{ order: SellerOrderDetail }>>(
        `${this.baseUrl}/seller/orders/${encodeURIComponent(id)}/refund`,
        { reason },
      )
      .pipe(map((response) => response.data.order));
  }

  listPayments(filters: SellerPaymentListFilters = {}): Observable<SellerPaymentListResult> {
    let params = new HttpParams();
    if (filters.status) {
      params = params.set('status', filters.status);
    }
    if (filters.q) {
      params = params.set('q', filters.q);
    }
    params = params.set('page', filters.page ?? 1).set('limit', filters.limit ?? 20);

    return this.http
      .get<ApiSuccess<SellerPaymentListResult['items']>>(`${this.baseUrl}/seller/payments`, {
        params,
      })
      .pipe(
        map((response) => ({
          items: response.data,
          meta: response.meta ?? emptyMeta,
        })),
      );
  }

  listRefunds(filters: SellerRefundListFilters = {}): Observable<SellerRefundListResult> {
    let params = new HttpParams();
    if (filters.status) {
      params = params.set('status', filters.status);
    }
    if (filters.q) {
      params = params.set('q', filters.q);
    }
    params = params.set('page', filters.page ?? 1).set('limit', filters.limit ?? 20);

    return this.http
      .get<ApiSuccess<SellerRefundListResult['items']>>(`${this.baseUrl}/seller/refunds`, {
        params,
      })
      .pipe(
        map((response) => ({
          items: response.data,
          meta: response.meta ?? emptyMeta,
        })),
      );
  }
}
