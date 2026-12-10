import { PaginationMeta } from './api.models';

export type ProductSort = 'featured' | 'newest' | 'price_asc' | 'price_desc' | 'name';

export interface Category {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  position: number;
  productCount: number;
}

export interface ProductCategory {
  id: string;
  name: string;
  slug: string;
}

export interface ProductAttribute {
  label: string;
  value: string;
}

export interface ProductImage {
  id: string;
  url: string;
  alt: string;
  position: number;
}

export interface ProductSummary {
  id: string;
  slug: string;
  title: string;
  brand: string;
  category: ProductCategory;
  pricePaise: number;
  compareAtPricePaise: number | null;
  discountPercent: number | null;
  currency: string;
  inStock: boolean;
  stockQuantity: number;
  isFeatured: boolean;
  primaryImageUrl: string | null;
  ratingAverage: number;
  reviewCount: number;
  attributes: ProductAttribute[];
  createdAt: string;
}

export interface ProductDetail extends ProductSummary {
  description: string;
  images: ProductImage[];
}

export interface ProductListFilters {
  category?: string;
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: ProductSort;
  featured?: boolean;
  page?: number;
  limit?: number;
}

export interface ProductListResult {
  items: ProductSummary[];
  meta: PaginationMeta;
}

export interface ProductDetailResult {
  product: ProductDetail;
  related: ProductSummary[];
}
