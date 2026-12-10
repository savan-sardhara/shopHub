import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess, PaginationMeta } from '../../core/models/api.models';
import {
  CreateReturnPayload,
  ReturnListFilters,
  ReturnListResult,
  ReturnRequest,
  UpdateReturnStatusPayload,
} from '../../core/models/return.models';
import { environment } from '../../../environments/environment';

const emptyMeta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };

@Injectable({ providedIn: 'root' })
export class ReturnsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  listForOrder(orderId: string): Observable<ReturnRequest[]> {
    return this.http
      .get<ApiSuccess<ReturnRequest[]>>(
        `${this.baseUrl}/orders/${encodeURIComponent(orderId)}/returns`,
      )
      .pipe(map((response) => response.data));
  }

  create(orderId: string, payload: CreateReturnPayload): Observable<ReturnRequest> {
    return this.http
      .post<ApiSuccess<{ returnRequest: ReturnRequest }>>(
        `${this.baseUrl}/orders/${encodeURIComponent(orderId)}/returns`,
        payload,
      )
      .pipe(map((response) => response.data.returnRequest));
  }

  listSeller(filters: ReturnListFilters = {}): Observable<ReturnListResult> {
    return this.list(`${this.baseUrl}/seller/returns`, filters);
  }

  updateSellerStatus(id: string, payload: UpdateReturnStatusPayload): Observable<ReturnRequest> {
    return this.http
      .patch<ApiSuccess<{ returnRequest: ReturnRequest }>>(
        `${this.baseUrl}/seller/returns/${encodeURIComponent(id)}/status`,
        payload,
      )
      .pipe(map((response) => response.data.returnRequest));
  }

  refundSeller(id: string): Observable<ReturnRequest> {
    return this.http
      .post<ApiSuccess<{ returnRequest: ReturnRequest }>>(
        `${this.baseUrl}/seller/returns/${encodeURIComponent(id)}/refund`,
        {},
      )
      .pipe(map((response) => response.data.returnRequest));
  }

  listAdmin(filters: ReturnListFilters = {}): Observable<ReturnListResult> {
    return this.list(`${this.baseUrl}/admin/returns`, filters);
  }

  updateAdminStatus(id: string, payload: UpdateReturnStatusPayload): Observable<ReturnRequest> {
    return this.http
      .patch<ApiSuccess<{ returnRequest: ReturnRequest }>>(
        `${this.baseUrl}/admin/returns/${encodeURIComponent(id)}/status`,
        payload,
      )
      .pipe(map((response) => response.data.returnRequest));
  }

  refundAdmin(id: string): Observable<ReturnRequest> {
    return this.http
      .post<ApiSuccess<{ returnRequest: ReturnRequest }>>(
        `${this.baseUrl}/admin/returns/${encodeURIComponent(id)}/refund`,
        {},
      )
      .pipe(map((response) => response.data.returnRequest));
  }

  private list(url: string, filters: ReturnListFilters): Observable<ReturnListResult> {
    let params = new HttpParams();
    if (filters.status) {
      params = params.set('status', filters.status);
    }
    if (filters.q) {
      params = params.set('q', filters.q);
    }
    params = params.set('page', filters.page ?? 1).set('limit', filters.limit ?? 20);

    return this.http.get<ApiSuccess<ReturnRequest[]>>(url, { params }).pipe(
      map((response) => ({
        items: response.data,
        meta: response.meta ?? emptyMeta,
      })),
    );
  }
}
