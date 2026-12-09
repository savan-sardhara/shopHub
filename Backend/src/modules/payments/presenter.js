const presentPaymentSession = ({ payment, order, keyId, customer }) => ({
  provider: payment.provider,
  keyId,
  providerOrderId: payment.provider_order_id,
  amountPaise: Number(payment.amount_paise),
  currency: payment.currency,
  name: 'ShopHub',
  description: `Order ${order.order_number}`,
  prefill: {
    name: customer.fullName || null,
    email: customer.email || null,
    contact: customer.phone || null,
  },
  notes: {
    orderId: order.id,
    orderNumber: order.order_number,
  },
});

const presentPaymentSummary = (row) => ({
  id: row.id,
  status: row.status,
  provider: row.provider,
  amountPaise: Number(row.amount_paise),
  currency: row.currency,
  method: row.method || null,
  capturedAt: row.captured_at ? new Date(row.captured_at).toISOString() : null,
});

module.exports = { presentPaymentSession, presentPaymentSummary };
