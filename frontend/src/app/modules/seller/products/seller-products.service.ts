import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess, PaginationMeta } from '../../../core/models/api.models';
import {
  PresignedImageUpload,
  PresignedImageUploadRequest,
  SellerProductDetail,
  SellerProductListFilters,
  SellerProductListResult,
  SellerProductPayload,
  SellerProductStats,
  SellerProductSummary,
} from '../../../core/models/seller-product.models';
import { environment } from '../../../../environments/environment';

const emptyMeta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };

@Injectable({ providedIn: 'root' })
export class SellerProductsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  list(filters: SellerProductListFilters = {}): Observable<SellerProductListResult> {
    let params = new HttpParams();

    if (filters.status) {
      params = params.set('status', filters.status);
    }
    if (filters.q) {
      params = params.set('q', filters.q);
    }
    params = params.set('page', filters.page ?? 1).set('limit', filters.limit ?? 20);

    return this.http
      .get<ApiSuccess<SellerProductSummary[]>>(`${this.baseUrl}/seller/products`, { params })
      .pipe(
        map((response) => ({
          items: response.data,
          meta: response.meta ?? emptyMeta,
        })),
      );
  }

  getStats(): Observable<SellerProductStats> {
    return this.http
      .get<ApiSuccess<{ stats: SellerProductStats }>>(`${this.baseUrl}/seller/products/stats`)
      .pipe(map((response) => response.data.stats));
  }

  get(id: string): Observable<SellerProductDetail> {
    return this.http
      .get<ApiSuccess<{ product: SellerProductDetail }>>(
        `${this.baseUrl}/seller/products/${encodeURIComponent(id)}`,
      )
      .pipe(map((response) => response.data.product));
  }

  create(payload: SellerProductPayload): Observable<SellerProductDetail> {
    return this.http
      .post<ApiSuccess<{ product: SellerProductDetail }>>(
        `${this.baseUrl}/seller/products`,
        payload,
      )
      .pipe(map((response) => response.data.product));
  }

  update(id: string, payload: SellerProductPayload): Observable<SellerProductDetail> {
    return this.http
      .patch<ApiSuccess<{ product: SellerProductDetail }>>(
        `${this.baseUrl}/seller/products/${encodeURIComponent(id)}`,
        payload,
      )
      .pipe(map((response) => response.data.product));
  }

  archive(id: string): Observable<SellerProductDetail> {
    return this.http
      .delete<ApiSuccess<{ product: SellerProductDetail }>>(
        `${this.baseUrl}/seller/products/${encodeURIComponent(id)}`,
      )
      .pipe(map((response) => response.data.product));
  }

  restore(id: string): Observable<SellerProductDetail> {
    return this.http
      .patch<ApiSuccess<{ product: SellerProductDetail }>>(
        `${this.baseUrl}/seller/products/${encodeURIComponent(id)}`,
        { status: 'draft' },
      )
      .pipe(map((response) => response.data.product));
  }

  presignImage(request: PresignedImageUploadRequest): Observable<PresignedImageUpload> {
    return this.http
      .post<ApiSuccess<{ upload: PresignedImageUpload }>>(`${this.baseUrl}/seller/uploads`, request)
      .pipe(map((response) => response.data.upload));
  }

  uploadImage(upload: PresignedImageUpload, file: File): Observable<void> {
    return this.http
      .put(upload.url, file, {
        headers: new HttpHeaders({ 'Content-Type': file.type }),
        responseType: 'text',
      })
      .pipe(map(() => undefined));
  }
}
