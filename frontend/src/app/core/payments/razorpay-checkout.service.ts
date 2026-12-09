import { Injectable } from '@angular/core';
import { PaymentSession, RazorpaySuccess } from '../models/payment.models';

interface RazorpayFailure {
  error?: {
    code?: string;
    description?: string;
    reason?: string;
  };
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill: PaymentSession['prefill'];
  notes: Record<string, string>;
  theme: { color: string };
  handler: (response: RazorpaySuccess) => void;
  modal: { ondismiss: () => void };
}

interface RazorpayInstance {
  open(): void;
  on(event: 'payment.failed', handler: (response: RazorpayFailure) => void): void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

export class RazorpayCheckoutDismissed extends Error {
  constructor() {
    super('Payment cancelled.');
    this.name = 'RazorpayCheckoutDismissed';
  }
}

export class RazorpayCheckoutFailed extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RazorpayCheckoutFailed';
  }
}

@Injectable({ providedIn: 'root' })
export class RazorpayCheckoutService {
  private scriptPromise: Promise<void> | null = null;

  async open(session: PaymentSession): Promise<RazorpaySuccess> {
    if (!session.keyId) {
      throw new RazorpayCheckoutFailed('Payments are not configured.');
    }

    await this.loadScript();

    const RazorpayCheckout = window.Razorpay;
    if (!RazorpayCheckout) {
      throw new RazorpayCheckoutFailed('Could not load Razorpay checkout.');
    }

    return new Promise<RazorpaySuccess>((resolve, reject) => {
      let settled = false;
      const finish = (action: () => void) => {
        if (settled) {
          return;
        }
        settled = true;
        action();
      };

      const checkout = new RazorpayCheckout({
        key: session.keyId as string,
        amount: session.amountPaise,
        currency: session.currency,
        name: session.name,
        description: session.description,
        order_id: session.providerOrderId,
        prefill: session.prefill,
        notes: session.notes,
        theme: { color: '#173f35' },
        handler: (response) => finish(() => resolve(response)),
        modal: {
          ondismiss: () => finish(() => reject(new RazorpayCheckoutDismissed())),
        },
      });

      checkout.on('payment.failed', (response) =>
        finish(() =>
          reject(
            new RazorpayCheckoutFailed(
              response.error?.description || 'The payment could not be completed.',
            ),
          ),
        ),
      );

      checkout.open();
    });
  }

  private loadScript(): Promise<void> {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return Promise.reject(new RazorpayCheckoutFailed('Razorpay is only available in a browser.'));
    }

    if (window.Razorpay) {
      return Promise.resolve();
    }

    if (!this.scriptPromise) {
      this.scriptPromise = new Promise<void>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => {
          this.scriptPromise = null;
          reject(new RazorpayCheckoutFailed('Could not load Razorpay checkout.'));
        };
        document.body.appendChild(script);
      });
    }

    return this.scriptPromise;
  }
}
