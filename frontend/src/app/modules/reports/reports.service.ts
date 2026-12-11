import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess, PaginationMeta } from '../../core/models/api.models';
import {
  ProductReport,
  ProductReportListFilters,
  ProductReportListResult,
  ProductReportReason,
  ProductReportStatus,
} from '../../core/models/report.models';
import { environment } from '../../../environments/environment';

const emptyMeta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };

@Injectable({ providedIn: 'root' })
export class ReportsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  createReport(
    slug: string,
    payload: { reason: ProductReportReason; details: string },
  ): Observable<ProductReport> {
    return this.http
      .post<ApiSuccess<{ report: ProductReport }>>(
        `${this.baseUrl}/products/${encodeURIComponent(slug)}/reports`,
        payload,
      )
      .pipe(map((response) => response.data.report));
  }

  listSellerReports(filters: ProductReportListFilters = {}): Observable<ProductReportListResult> {
    return this.listReports('seller', filters);
  }

  listAdminReports(filters: ProductReportListFilters = {}): Observable<ProductReportListResult> {
    return this.listReports('admin', filters);
  }

  updateReport(
    id: string,
    input: { status?: ProductReportStatus; adminNote?: string | null },
  ): Observable<ProductReport> {
    return this.http
      .patch<ApiSuccess<{ report: ProductReport }>>(
        `${this.baseUrl}/admin/reports/${encodeURIComponent(id)}`,
        input,
      )
      .pipe(map((response) => response.data.report));
  }

  private listReports(
    scope: 'seller' | 'admin',
    filters: ProductReportListFilters,
  ): Observable<ProductReportListResult> {
    let params = new HttpParams();
    if (filters.status) {
      params = params.set('status', filters.status);
    }
    params = params.set('page', filters.page ?? 1).set('limit', filters.limit ?? 20);

    return this.http
      .get<ApiSuccess<ProductReport[]>>(`${this.baseUrl}/${scope}/reports`, { params })
      .pipe(
        map((response) => ({
          items: response.data,
          meta: response.meta ?? emptyMeta,
        })),
      );
  }
}
