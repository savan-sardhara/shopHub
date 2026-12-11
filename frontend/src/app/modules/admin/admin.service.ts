import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess, PaginationMeta } from '../../core/models/api.models';
import {
  SellerListFilters,
  SellerMessage,
  SellerProfile,
  SellerStatus,
} from '../../core/models/identity.models';
import { AdminHomepage, HomepageConfig } from '../../core/models/homepage.models';
import { environment } from '../../../environments/environment';

const emptyMeta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };

export type AdminDashboardRange = 7 | 30 | 90;

export interface AdminDashboardSummary {
  visitors: number;
  sessions: number;
  pageViews: number;
  logins: number;
  signups: number;
  orders: number;
  paidOrders: number;
  gmvPaise: number;
  aovPaise: number;
  activeSellers: number;
  pendingSellers: number;
  activeProducts: number;
  featuredProducts: number;
  activeCategories: number;
}

export interface AdminDashboardSeriesPoint {
  date: string;
  visitors: number;
  sessions: number;
  pageViews: number;
  logins: number;
  signups: number;
  orders: number;
  paidOrders: number;
  gmvPaise: number;
}

export interface AdminDashboardProduct {
  id: string | null;
  slug: string;
  title: string;
  imageUrl: string | null;
  units: number;
  revenuePaise: number;
  seller: { id: string; storeName: string | null; storeSlug: string | null } | null;
  latestOrder: { id: string; orderNumber: string | null } | null;
}

export interface AdminDashboard {
  rangeDays: AdminDashboardRange;
  summary: AdminDashboardSummary;
  series: AdminDashboardSeriesPoint[];
  topProducts: AdminDashboardProduct[];
}

export interface SellerListResult {
  items: SellerProfile[];
  meta: PaginationMeta;
}

export interface AdminCategory {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  imageKey: string | null;
  position: number;
  isActive: boolean;
  productCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCategoryInput {
  name?: string;
  slug?: string;
  description?: string | null;
  imageKey?: string | null;
  position?: number;
  isActive?: boolean;
}

export interface AdminImageUploadRequest {
  filename: string;
  contentType: string;
  size: number;
}

export interface AdminImageUpload {
  key: string;
  url: string;
  publicUrl: string;
  expiresIn: number;
}

export type AdminProductStatus = 'draft' | 'active' | 'archived';

export interface AdminProduct {
  id: string;
  slug: string;
  title: string;
  brand: string;
  category: { id: string; name: string; slug: string };
  sellerStoreName: string | null;
  pricePaise: number;
  compareAtPricePaise: number | null;
  currency: string;
  stockQuantity: number;
  status: AdminProductStatus;
  isFeatured: boolean;
  primaryImageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminProductFilters {
  q?: string;
  status?: AdminProductStatus;
  categoryId?: string;
  sellerId?: string;
  featured?: boolean;
  page?: number;
  limit?: number;
}

export interface AdminProductListResult {
  items: AdminProduct[];
  meta: PaginationMeta;
}

export interface AdminSellerDetail {
  seller: SellerProfile;
  stats: {
    total: number;
    active: number;
    draft: number;
    archived: number;
    units: number;
  };
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  getDashboard(days: AdminDashboardRange): Observable<AdminDashboard> {
    const params = new HttpParams().set('days', String(days));
    return this.http
      .get<ApiSuccess<{ dashboard: AdminDashboard }>>(`${this.baseUrl}/admin/dashboard`, { params })
      .pipe(map((response) => response.data.dashboard));
  }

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

  getSeller(sellerId: string): Observable<AdminSellerDetail> {
    return this.http
      .get<ApiSuccess<AdminSellerDetail>>(
        `${this.baseUrl}/admin/sellers/${encodeURIComponent(sellerId)}`,
      )
      .pipe(map((response) => response.data));
  }

  getSellerMessages(sellerId: string): Observable<SellerMessage[]> {
    return this.http
      .get<ApiSuccess<{ messages: SellerMessage[] }>>(
        `${this.baseUrl}/admin/sellers/${encodeURIComponent(sellerId)}/messages`,
      )
      .pipe(map((response) => response.data.messages));
  }

  sendSellerMessage(sellerId: string, body: string): Observable<SellerMessage> {
    return this.http
      .post<ApiSuccess<{ message: SellerMessage }>>(
        `${this.baseUrl}/admin/sellers/${encodeURIComponent(sellerId)}/messages`,
        { body },
      )
      .pipe(map((response) => response.data.message));
  }

  listCategories(): Observable<AdminCategory[]> {
    return this.http
      .get<ApiSuccess<AdminCategory[]>>(`${this.baseUrl}/admin/categories`)
      .pipe(map((response) => response.data));
  }

  createCategory(input: AdminCategoryInput): Observable<AdminCategory> {
    return this.http
      .post<ApiSuccess<{ category: AdminCategory }>>(`${this.baseUrl}/admin/categories`, input)
      .pipe(map((response) => response.data.category));
  }

  updateCategory(id: string, input: AdminCategoryInput): Observable<AdminCategory> {
    return this.http
      .patch<ApiSuccess<{ category: AdminCategory }>>(
        `${this.baseUrl}/admin/categories/${encodeURIComponent(id)}`,
        input,
      )
      .pipe(map((response) => response.data.category));
  }

  presignCategoryImage(request: AdminImageUploadRequest): Observable<AdminImageUpload> {
    return this.presignImage(request, 'category');
  }

  presignHomepageImage(request: AdminImageUploadRequest): Observable<AdminImageUpload> {
    return this.presignImage(request, 'homepage');
  }

  uploadImage(upload: AdminImageUpload, file: File): Observable<void> {
    return this.http
      .put(upload.url, file, {
        headers: new HttpHeaders({ 'Content-Type': file.type }),
        responseType: 'text',
      })
      .pipe(map(() => undefined));
  }

  private presignImage(
    request: AdminImageUploadRequest,
    usage: 'category' | 'homepage',
  ): Observable<AdminImageUpload> {
    return this.http
      .post<ApiSuccess<{ upload: AdminImageUpload }>>(`${this.baseUrl}/admin/uploads`, {
        ...request,
        usage,
      })
      .pipe(map((response) => response.data.upload));
  }

  listProducts(filters: AdminProductFilters = {}): Observable<AdminProductListResult> {
    let params = new HttpParams();
    if (filters.q) params = params.set('q', filters.q);
    if (filters.status) params = params.set('status', filters.status);
    if (filters.categoryId) params = params.set('categoryId', filters.categoryId);
    if (filters.sellerId) params = params.set('sellerId', filters.sellerId);
    if (filters.featured !== undefined) params = params.set('featured', String(filters.featured));
    params = params.set('page', filters.page ?? 1).set('limit', filters.limit ?? 20);

    return this.http
      .get<ApiSuccess<AdminProduct[]>>(`${this.baseUrl}/admin/products`, { params })
      .pipe(
        map((response) => ({
          items: response.data,
          meta: response.meta ?? emptyMeta,
        })),
      );
  }

  archiveProduct(id: string): Observable<AdminProduct> {
    return this.http
      .delete<ApiSuccess<{ product: AdminProduct }>>(
        `${this.baseUrl}/admin/products/${encodeURIComponent(id)}`,
      )
      .pipe(map((response) => response.data.product));
  }

  setProductFeatured(id: string, isFeatured: boolean): Observable<AdminProduct> {
    return this.http
      .patch<ApiSuccess<{ product: AdminProduct }>>(
        `${this.baseUrl}/admin/products/${encodeURIComponent(id)}/featured`,
        { isFeatured },
      )
      .pipe(map((response) => response.data.product));
  }

  getHomepage(): Observable<AdminHomepage> {
    return this.http
      .get<ApiSuccess<{ homepage: AdminHomepage }>>(`${this.baseUrl}/admin/homepage`)
      .pipe(map((response) => response.data.homepage));
  }

  updateHomepage(config: HomepageConfig): Observable<AdminHomepage> {
    return this.http
      .patch<ApiSuccess<{ homepage: AdminHomepage }>>(`${this.baseUrl}/admin/homepage`, { config })
      .pipe(map((response) => response.data.homepage));
  }
}
