import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess, PaginationMeta } from '../../core/models/api.models';
import {
  CreateOrderPayload,
  OrderDetail,
  OrderListFilters,
  OrderListResult,
  OrderSummary,
} from '../../core/models/order.models';
import {
  CreateOrderResult,
  PaymentSessionResult,
  VerifyPaymentPayload,
} from '../../core/models/payment.models';
import { environment } from '../../../environments/environment';

const emptyMeta: PaginationMeta = { page: 1, limit: 10, total: 0, totalPages: 0 };

@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/orders`;
  private readonly paymentsUrl = `${environment.apiUrl}/payments`;

  createOrder(payload: CreateOrderPayload): Observable<CreateOrderResult> {
    return this.http
      .post<ApiSuccess<CreateOrderResult>>(this.baseUrl, payload, {
        withCredentials: true,
      })
      .pipe(map((response) => response.data));
  }

  listOrders(filters: OrderListFilters = {}): Observable<OrderListResult> {
    let params = new HttpParams().set('page', filters.page ?? 1).set('limit', filters.limit ?? 10);

    return this.http.get<ApiSuccess<OrderSummary[]>>(this.baseUrl, { params }).pipe(
      map((response) => ({
        items: response.data,
        meta: response.meta ?? emptyMeta,
      })),
    );
  }

  getOrder(id: string): Observable<OrderDetail> {
    return this.http
      .get<ApiSuccess<{ order: OrderDetail }>>(`${this.baseUrl}/${encodeURIComponent(id)}`)
      .pipe(map((response) => response.data.order));
  }

  createPayment(id: string): Observable<PaymentSessionResult> {
    return this.http
      .post<ApiSuccess<PaymentSessionResult>>(
        `${this.baseUrl}/${encodeURIComponent(id)}/payments`,
        {},
        { withCredentials: true },
      )
      .pipe(map((response) => response.data));
  }

  verifyPayment(payload: VerifyPaymentPayload): Observable<OrderDetail> {
    return this.http
      .post<ApiSuccess<{ order: OrderDetail }>>(`${this.paymentsUrl}/verify`, payload, {
        withCredentials: true,
      })
      .pipe(map((response) => response.data.order));
  }

  cancelOrder(id: string, reason?: string): Observable<OrderDetail> {
    return this.http
      .post<ApiSuccess<{ order: OrderDetail }>>(
        `${this.baseUrl}/${encodeURIComponent(id)}/cancel`,
        reason ? { reason } : {},
        { withCredentials: true },
      )
      .pipe(map((response) => response.data.order));
  }
}
