import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess, PaginationMeta } from '../../core/models/api.models';
import { SellerListFilters, SellerProfile, SellerStatus } from '../../core/models/identity.models';
import { environment } from '../../../environments/environment';

const emptyMeta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };

export interface SellerListResult {
  items: SellerProfile[];
  meta: PaginationMeta;
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  listSellers(filters: SellerListFilters = {}): Observable<SellerListResult> {
    let params = new HttpParams();
    if (filters.status) {
      params = params.set('status', filters.status);
    }
    params = params.set('page', filters.page ?? 1).set('limit', filters.limit ?? 20);

    return this.http
      .get<ApiSuccess<SellerProfile[]>>(`${this.baseUrl}/admin/sellers`, { params })
      .pipe(
        map((response) => ({
          items: response.data,
          meta: response.meta ?? emptyMeta,
        })),
      );
  }

  moderate(
    sellerId: string,
    status: Extract<SellerStatus, 'approved' | 'rejected'>,
    rejectionReason?: string,
  ): Observable<SellerProfile> {
    return this.http
      .patch<ApiSuccess<{ sellerProfile: SellerProfile }>>(
        `${this.baseUrl}/admin/sellers/${encodeURIComponent(sellerId)}`,
        { status, rejectionReason },
      )
      .pipe(map((response) => response.data.sellerProfile));
  }
}
