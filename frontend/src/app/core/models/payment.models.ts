import { OrderDetail } from './order.models';

export interface PaymentSession {
  provider: string;
  keyId: string | null;
  providerOrderId: string;
  amountPaise: number;
  currency: string;
  name: string;
  description: string;
  prefill: {
    name: string | null;
    email: string | null;
    contact: string | null;
  };
  notes: Record<string, string>;
}

export interface CreateOrderResult {
  order: OrderDetail;
  payment: PaymentSession | null;
}

export interface PaymentSessionResult {
  order: OrderDetail;
  payment: PaymentSession;
}

export interface VerifyPaymentPayload {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

export interface RazorpaySuccess {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}
