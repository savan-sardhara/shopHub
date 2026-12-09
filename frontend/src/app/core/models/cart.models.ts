export interface CartItem {
  id: string;
  productId: string;
  slug: string;
  title: string;
  brand: string;
  imageUrl: string | null;
  pricePaise: number;
  currency: string;
  quantity: number;
  lineTotalPaise: number;
  stockQuantity: number;
  maxQuantity: number;
  inStock: boolean;
  available: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface Cart {
  id: string | null;
  items: CartItem[];
  itemCount: number;
  hasUnavailable: boolean;
  subtotalPaise: number;
  shippingPaise: number;
  totalPaise: number;
  currency: string;
  freeShippingThresholdPaise: number;
  freeShippingRemainingPaise: number;
  updatedAt: string | null;
}

export interface AddCartItemPayload {
  productId: string;
  quantity?: number;
}
