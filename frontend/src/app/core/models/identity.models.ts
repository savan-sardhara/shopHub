export type UserRole = 'customer' | 'seller' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type SellerStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface SellerProfile {
  id: string;
  storeName: string;
  storeSlug: string;
  description: string | null;
  status: SellerStatus;
  rejectionReason: string | null;
  supportEmail: string | null;
  supportPhone: string | null;
  orderProcessingDays: number;
  returnWindowDays: number;
  shippingPolicy: string | null;
  returnPolicy: string | null;
  notifyNewOrders: boolean;
  notifyLowStock: boolean;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    email: string;
    fullName: string;
    status: UserStatus;
  };
}

export type SellerMessageRole = 'admin' | 'seller';

export interface SellerMessage {
  id: string;
  sellerId: string;
  senderId: string | null;
  senderRole: SellerMessageRole;
  senderName: string | null;
  senderEmail: string | null;
  body: string;
  createdAt: string;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  sellerProfile: SellerProfile | null;
}

export interface AuthSessionResponse {
  user: AuthUser;
  accessToken: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload extends LoginPayload {
  fullName: string;
  phone?: string;
}

export interface PasswordResetRequest {
  email: string;
}

export interface PasswordResetPayload {
  token: string;
  password: string;
}

export interface EmailActionResponse {
  sent?: boolean;
  verified?: boolean;
  reset?: boolean;
  user?: AuthUser;
}

export interface UpdateProfilePayload {
  fullName?: string;
  email?: string;
  phone?: string | null;
}

export interface Address {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AddressPayload {
  label?: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  postalCode: string;
  country?: string;
  isDefault?: boolean;
}

export interface SellerApplicationPayload {
  storeName: string;
  description?: string | null;
}

export interface SellerProfileUpdatePayload {
  storeName?: string;
  description?: string | null;
  supportEmail?: string | null;
  supportPhone?: string | null;
  orderProcessingDays?: number;
  returnWindowDays?: number;
  shippingPolicy?: string | null;
  returnPolicy?: string | null;
  notifyNewOrders?: boolean;
  notifyLowStock?: boolean;
}

export interface SellerListFilters {
  status?: SellerStatus;
  page?: number;
  limit?: number;
}
