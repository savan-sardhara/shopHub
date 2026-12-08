import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess, PaginationMeta } from '../../core/models/api.models';
import {
  Category,
  ProductDetailResult,
  ProductListFilters,
  ProductListResult,
  ProductSummary,
} from '../../core/models/catalog.models';
import { environment } from '../../../environments/environment';

const emptyMeta: PaginationMeta = { page: 1, limit: 24, total: 0, totalPages: 0 };

@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  getCategories(): Observable<Category[]> {
    return this.http
      .get<ApiSuccess<Category[]>>(`${this.baseUrl}/categories`)
      .pipe(map((response) => response.data));
  }

  listProducts(filters: ProductListFilters = {}): Observable<ProductListResult> {
    let params = new HttpParams();

    if (filters.category) {
      params = params.set('category', filters.category);
    }
    if (filters.q) {
      params = params.set('q', filters.q);
    }
    if (filters.minPrice !== undefined) {
      params = params.set('min_price', filters.minPrice);
    }
    if (filters.maxPrice !== undefined) {
      params = params.set('max_price', filters.maxPrice);
    }
    if (filters.featured !== undefined) {
      params = params.set('featured', filters.featured);
    }
    if (filters.sort) {
      params = params.set('sort', filters.sort);
    }
    params = params.set('page', filters.page ?? 1).set('limit', filters.limit ?? 24);

    return this.http.get<ApiSuccess<ProductSummary[]>>(`${this.baseUrl}/products`, { params }).pipe(
      map((response) => ({
        items: response.data,
        meta: response.meta ?? emptyMeta,
      })),
    );
  }

  getProduct(slug: string): Observable<ProductDetailResult> {
    return this.http
      .get<ApiSuccess<ProductDetailResult>>(`${this.baseUrl}/products/${encodeURIComponent(slug)}`)
      .pipe(map((response) => response.data));
  }
}
