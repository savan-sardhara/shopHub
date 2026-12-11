import { PaginationMeta } from './api.models';

export type ProductReportStatus = 'open' | 'reviewing' | 'resolved' | 'dismissed';

export type ProductReportReason =
  'counterfeit' | 'prohibited' | 'misleading' | 'damaged' | 'wrong_category' | 'other';

export interface ProductReport {
  id: string;
  reason: ProductReportReason;
  details: string;
  status: ProductReportStatus;
  adminNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  product: {
    id: string;
    title: string;
    slug: string;
    status: string;
    imageUrl: string | null;
  };
  seller: { id: string; storeName: string | null; storeSlug: string | null } | null;
  reporter: { id: string; name: string; email: string | null };
}

export interface ProductReportListFilters {
  status?: ProductReportStatus;
  page?: number;
  limit?: number;
}

export interface ProductReportListResult {
  items: ProductReport[];
  meta: PaginationMeta;
}
