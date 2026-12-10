import { PaginationMeta } from './api.models';
import { ProductCategory } from './catalog.models';

export type SellerProductStatus = 'draft' | 'active' | 'archived';

export interface SellerProductImage {
  id: string;
  storageKey: string;
  url: string;
  alt: string;
  position: number;
}

export interface SellerProductSummary {
  id: string;
  slug: string;
  title: string;
  brand: string;
  category: ProductCategory;
  pricePaise: number;
  compareAtPricePaise: number | null;
  currency: string;
  stockQuantity: number;
  status: SellerProductStatus;
  primaryImageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SellerProductDetail extends SellerProductSummary {
  description: string;
  attributes: Record<string, string>;
  images: SellerProductImage[];
}

export interface SellerProductImagePayload {
  storageKey: string;
  alt: string;
}

export interface SellerProductPayload {
  categoryId: string;
  title: string;
  brand: string;
  description: string;
  pricePaise: number;
  compareAtPricePaise: number | null;
  stockQuantity: number;
  status: 'draft' | 'active';
  attributes: Record<string, string>;
  images: SellerProductImagePayload[];
}

export interface SellerProductListFilters {
  status?: SellerProductStatus;
  q?: string;
  page?: number;
  limit?: number;
}

export interface SellerProductListResult {
  items: SellerProductSummary[];
  meta: PaginationMeta;
}

export interface SellerProductStats {
  total: number;
  active: number;
  draft: number;
  archived: number;
  outOfStock: number;
  lowStock: number;
  activeStockUnits: number;
  lowStockThreshold: number;
  lowStockProducts: SellerProductSummary[];
}

export interface PresignedImageUpload {
  key: string;
  url: string;
  publicUrl: string;
  expiresIn: number;
}

export interface PresignedImageUploadRequest {
  filename: string;
  contentType: string;
  size: number;
}
