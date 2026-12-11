const crypto = require('node:crypto');
const ApiError = require('../../utils/ApiError');
const config = require('../../config/env');
const { withTransaction } = require('../../config/db');
const { newId } = require('../../utils/id');
const { formatINR } = require('../../utils/money');
const events = require('../../events');
const { EVENTS } = require('../../events/names');
const payments = require('../../infra/payments');
const cartService = require('../cart/service');
const catalogService = require('../catalog/service');
const ordersModel = require('../orders/model');
const paymentsModel = require('./model');
const notifications = require('./notifications');

const HOLD_MS = config.payments.holdMinutes * 60 * 1000;

const holdExpiresAt = () => new Date(Date.now() + HOLD_MS);

const requireRazorpay = () => {
  if (config.payments.driver !== 'razorpay') {
    throw ApiError.badRequest('Card payments are not enabled');
  }
};

const paymentAmountLimitMessage = (amountPaise, maxPaise) => {
  const amount = formatINR(amountPaise);
  const max = formatINR(maxPaise);
  return `This order total (${amount}) exceeds the ${max} limit for online card payments. Please reduce the order value or contact support.`;
};

const assertPaymentAmountSupported = (amountPaise) => {
  if (config.payments.driver !== 'razorpay') {
    return;
  }
  const maxPaise = Number(config.payments.razorpay.maxOrderAmountPaise);
  const totalPaise = Number(amountPaise);
  if (Number.isFinite(maxPaise) && totalPaise > maxPaise) {
    throw ApiError.badRequest(paymentAmountLimitMessage(totalPaise, maxPaise));
  }
};

const isPaymentAmountLimitError = (error) => {
  const description =
    error?.error?.description ||
    error?.error?.message ||
    error?.description ||
    error?.message ||
    '';
  return /amount exceeds (the )?maximum amount/i.test(String(description));
};

const paymentCustomer = (order, user) => ({
  fullName: order.shipping_address?.fullName || user?.fullName || user?.full_name || null,
  email: user?.email || null,
  phone: order.shipping_address?.phone || user?.phone || null,
});

const sendPaidNotification = async (orderId, paymentId) => {
  const order = await ordersModel.findOrderWithUser(orderId);
  if (!order) {
    return;
  }
  void notifications.notifyOrderPaid({
    order,
    user: { email: order.user_email, fullName: order.user_full_name },
  });
  events.publish(EVENTS.PAYMENT_CAPTURED, { orderId, paymentId });
  events.publish(EVENTS.ORDER_STATUS_CHANGED, { orderId, status: 'placed' });
};

const sendFailedNotification = async (orderId) => {
  const order = await ordersModel.findOrderWithUser(orderId);
  if (!order) {
    return;
  }
  void notifications.notifyPaymentFailed({
    order,
    user: { email: order.user_email, fullName: order.user_full_name },
  });
};

const sendCancelledNotification = async (orderId, refunded) => {
  const order = await ordersModel.findOrderWithUser(orderId);
  if (!order) {
    return;
  }
  void notifications.notifyOrderCancelled({
    order,
    user: { email: order.user_email, fullName: order.user_full_name },
    refunded,
  });
  events.publish(EVENTS.ORDER_STATUS_CHANGED, { orderId, status: 'cancelled' });
};

const applyCapturedInTransaction = async ({ payment, providerPaymentId, method }, client) => {
  if (payment.order_status === 'cancelled') {
    await paymentsModel.markCaptured({ id: payment.id, providerPaymentId, method }, client);
    return { changed: false, lateCapture: true, orderId: payment.order_id };
  }

  if (payment.status === 'captured' || payment.order_payment_status === 'paid') {
    return { changed: false, lateCapture: false, orderId: payment.order_id };
  }

  const captured = await paymentsModel.markCaptured(
    { id: payment.id, providerPaymentId, method },
    client,
  );
  if (!captured) {
    return { changed: false, lateCapture: false, orderId: payment.order_id };
  }

  await ordersModel.markOrderPaid(payment.order_id, client);
  if (payment.order_status !== 'placed') {
    await ordersModel.createStatusHistory(
      {
        id: newId(),
        orderId: payment.order_id,
        fromStatus: payment.order_status,
        toStatus: 'placed',
        note: 'Payment captured',
      },
      client,
    );
  }

  return { changed: true, lateCapture: false, orderId: payment.order_id };
};

const applyFailedInTransaction = async (
  { payment, providerPaymentId, failureCode, failureDescription },
  client,
) => {
  if (payment.status === 'captured' || payment.status === 'refunded') {
    return { changed: false, orderId: payment.order_id };
  }

  const failed = await paymentsModel.markFailed(
    { id: payment.id, providerPaymentId, failureCode, failureDescription },
    client,
  );
  return { changed: Boolean(failed), orderId: payment.order_id };
};

const applyAuthorizedInTransaction = async ({ payment, providerPaymentId, method }, client) => {
  if (payment.status !== 'created') {
    return { changed: false, orderId: payment.order_id };
  }
  const authorized = await paymentsModel.markAuthorized(
    { id: payment.id, providerPaymentId, method },
    client,
  );
  return { changed: Boolean(authorized), orderId: payment.order_id };
};

const createPaymentForOrder = async ({ order, user }) => {
  requireRazorpay();
  assertPaymentAmountSupported(order.total_paise);

  if (order.status !== 'pending_payment') {
    throw ApiError.conflict('This order is no longer awaiting payment');
  }
  if (order.payment_status === 'paid') {
    throw ApiError.conflict('This order is already paid');
  }
  if (order.payment_expires_at && new Date(order.payment_expires_at) <= new Date()) {
    throw ApiError.conflict('The payment window for this order has expired');
  }

  const customer = paymentCustomer(order, user);

  let providerOrder;
  try {
    providerOrder = await payments.createPaymentOrder({
      amount: Number(order.total_paise),
      currency: order.currency,
      receipt: order.order_number,
      notes: {
        orderId: order.id,
        orderNumber: order.order_number,
        userId: order.user_id,
      },
    });
  } catch (error) {
    console.error('Razorpay order creation failed', error);
    if (isPaymentAmountLimitError(error)) {
      const amount = formatINR(Number(order.total_paise));
      throw ApiError.badRequest(
        `This order total (${amount}) exceeds the online payment limit for card payments. ` +
          'Please reduce the order value or contact support.',
      );
    }
    throw ApiError.badGateway('We could not start the payment. Please try again.');
  }

  try {
    const payment = await withTransaction(async (client) => {
      const lockedOrder = await ordersModel.findOrderByIdForUser(order.id, order.user_id, client, {
        forUpdate: true,
      });

      if (!lockedOrder || lockedOrder.status !== 'pending_payment') {
        throw ApiError.conflict('This order is no longer awaiting payment');
      }
      if (lockedOrder.payment_status === 'paid') {
        throw ApiError.conflict('This order is already paid');
      }
      if (
        lockedOrder.payment_expires_at &&
        new Date(lockedOrder.payment_expires_at) <= new Date()
      ) {
        throw ApiError.conflict('The payment window for this order has expired');
      }

      const expiresAt = holdExpiresAt();
      await paymentsModel.markExpiredForOrder(order.id, client);
      await ordersModel.markOrderPendingPayment(order.id, { expiresAt }, client);

      return paymentsModel.createPaymentAttempt(
        {
          id: newId(),
          orderId: order.id,
          provider: providerOrder.provider,
          providerOrderId: providerOrder.id,
          amountPaise: providerOrder.amount,
          currency: providerOrder.currency,
          status: 'created',
          expiresAt,
        },
        client,
      );
    });

    return { payment, keyId: providerOrder.keyId, customer };
  } catch (error) {
    console.error('Payment attempt persistence failed', {
      orderId: order.id,
      providerOrderId: providerOrder.id,
      error,
    });
    throw error;
  }
};

const verifyPayment = async ({ userId, providerOrderId, paymentId, signature }) => {
  requireRazorpay();

  const attempt = await paymentsModel.findByProviderOrderIdForUser(providerOrderId, userId);
  if (!attempt) {
    throw ApiError.notFound('Payment attempt not found');
  }
  if (attempt.status === 'captured' || attempt.order_payment_status === 'paid') {
    return { orderId: attempt.order_id, changed: false };
  }
  if (['failed', 'expired', 'refunded'].includes(attempt.status)) {
    throw ApiError.badRequest('This payment attempt can no longer be verified');
  }

  let signatureValid = false;
  try {
    signatureValid = payments.verifyPaymentSignature({
      orderId: attempt.provider_order_id,
      paymentId,
      signature,
    });
  } catch (error) {
    console.error('Payment signature check failed', error);
  }
  if (!signatureValid) {
    throw ApiError.badRequest('Payment signature verification failed');
  }

  let providerPayment;
  try {
    providerPayment = await payments.fetchPayment(paymentId);
  } catch (error) {
    console.error('Razorpay payment fetch failed', error);
    throw ApiError.badGateway('We could not confirm the payment with Razorpay.');
  }

  if (
    providerPayment.orderId !== attempt.provider_order_id ||
    providerPayment.amount !== Number(attempt.amount_paise) ||
    providerPayment.currency !== attempt.currency
  ) {
    throw ApiError.badRequest('Payment details do not match this order');
  }

  if (providerPayment.status === 'failed') {
    await withTransaction((client) =>
      applyFailedInTransaction(
        {
          payment: attempt,
          providerPaymentId: providerPayment.id,
          failureCode: providerPayment.errorCode,
          failureDescription: providerPayment.errorDescription,
        },
        client,
      ),
    );
    void sendFailedNotification(attempt.order_id);
    throw ApiError.badRequest('The payment failed. You can retry from your order.');
  }

  if (!providerPayment.captured) {
    if (providerPayment.status !== 'authorized') {
      throw ApiError.badRequest('The payment is not captured yet. Please wait and try again.');
    }

    try {
      providerPayment = await payments.capturePayment({
        paymentId,
        amount: Number(attempt.amount_paise),
        currency: attempt.currency,
      });
    } catch (error) {
      console.error('Razorpay capture failed', error);
      throw ApiError.badGateway('We could not capture the payment. Please contact support.');
    }
  }

  let result;
  try {
    result = await withTransaction(async (client) => {
      const locked = await paymentsModel.findByProviderOrderId(attempt.provider_order_id, client, {
        forUpdate: true,
      });
      if (!locked) {
        throw ApiError.notFound('Payment attempt not found');
      }
      return applyCapturedInTransaction(
        {
          payment: locked,
          providerPaymentId: providerPayment.id,
          method: providerPayment.method,
        },
        client,
      );
    });
  } catch (error) {
    console.error('Payment state update failed', error);
    throw ApiError.badGateway('We confirmed the payment but could not update the order.');
  }

  if (result.lateCapture) {
    await refundLateCapture({
      payment: attempt,
      providerPaymentId: providerPayment.id,
    });
    throw ApiError.conflict(
      'The order expired before payment completed. The payment is being refunded.',
    );
  }

  if (result.changed) {
    void sendPaidNotification(result.orderId, providerPayment.id);
  }

  return { orderId: result.orderId, changed: result.changed };
};

const refundLateCapture = async ({ payment, providerPaymentId }) => {
  try {
    const refund = await payments.refundPayment({
      paymentId: providerPaymentId,
      amount: Number(payment.amount_paise),
      notes: { orderId: payment.order_id, reason: 'Order expired before capture' },
    });

    await withTransaction(async (client) => {
      await paymentsModel.createRefund(
        {
          id: newId(),
          paymentId: payment.id,
          providerRefundId: refund.id,
          amountPaise: refund.amount,
          status: refund.status === 'processed' ? 'processed' : 'pending',
          reason: 'Order expired before capture',
          processedAt: refund.status === 'processed' ? new Date() : null,
        },
        client,
      );
      await paymentsModel.markRefunded(payment.id, client);
      await ordersModel.markOrderRefunded(payment.order_id, client);
    });

    void sendCancelledNotification(payment.order_id, true);
  } catch (error) {
    console.error('Late capture refund failed', error);
  }
};

const cancelOrder = async ({ order, user, reason }) => {
  if (order.status === 'cancelled') {
    return order;
  }
  if (['shipped', 'delivered'].includes(order.status)) {
    throw ApiError.conflict('This order can no longer be cancelled');
  }

  if (order.payment_status === 'paid') {
    const payment = await paymentsModel.findCapturedByOrderId(order.id);
    if (!payment || !payment.provider_payment_id) {
      throw ApiError.conflict('The captured payment could not be found');
    }

    let refund;
    try {
      refund = await payments.refundPayment({
        paymentId: payment.provider_payment_id,
        amount: Number(payment.amount_paise),
        notes: { orderId: order.id, reason: reason || 'Customer cancelled order' },
      });
    } catch (error) {
      console.error('Razorpay refund failed', error);
      throw ApiError.badGateway('We could not process the refund. Please try again.');
    }

    const updated = await withTransaction(async (client) => {
      const lockedOrder = await ordersModel.findOrderByIdForUser(order.id, order.user_id, client, {
        forUpdate: true,
      });
      if (!lockedOrder || lockedOrder.status === 'cancelled') {
        return lockedOrder || order;
      }

      await paymentsModel.createRefund(
        {
          id: newId(),
          paymentId: payment.id,
          providerRefundId: refund.id,
          amountPaise: refund.amount,
          status: refund.status === 'processed' ? 'processed' : 'pending',
          reason: reason || 'Customer cancelled order',
          createdBy: user?.id || null,
          processedAt: refund.status === 'processed' ? new Date() : null,
        },
        client,
      );
      await paymentsModel.markRefunded(payment.id, client);
      await ordersModel.markOrderRefunded(order.id, client);

      const items = await ordersModel.findOrderItems(order.id, client);
      for (const item of items) {
        await catalogService.restoreStock(item.product_id, Number(item.quantity), client);
      }

      await ordersModel.createStatusHistory(
        {
          id: newId(),
          orderId: order.id,
          fromStatus: lockedOrder.status,
          toStatus: 'cancelled',
          note: reason || 'Order cancelled and refunded',
          createdBy: user?.id || null,
        },
        client,
      );

      return ordersModel.findOrderById(order.id, client);
    });

    void sendCancelledNotification(order.id, true);
    return updated;
  }

  const updated = await withTransaction(async (client) => {
    const lockedOrder = await ordersModel.findOrderByIdForUser(order.id, order.user_id, client, {
      forUpdate: true,
    });
    if (!lockedOrder || lockedOrder.status === 'cancelled') {
      return lockedOrder || order;
    }

    await paymentsModel.markExpiredForOrder(order.id, client);
    await ordersModel.markOrderCancelled(order.id, { paymentStatus: 'failed' }, client);

    const items = await ordersModel.findOrderItems(order.id, client);
    for (const item of items) {
      await catalogService.restoreStock(item.product_id, Number(item.quantity), client);
    }

    await cartService.restoreCartItems(
      {
        cartId: lockedOrder.cart_id,
        userId: lockedOrder.user_id,
        items,
      },
      client,
    );

    await ordersModel.createStatusHistory(
      {
        id: newId(),
        orderId: order.id,
        fromStatus: lockedOrder.status,
        toStatus: 'cancelled',
        note: reason || 'Order cancelled',
        createdBy: user?.id || null,
      },
      client,
    );

    return ordersModel.findOrderById(order.id, client);
  });

  void sendCancelledNotification(order.id, false);
  return updated;
};

let expireRunning = false;

const expirePendingOrders = async () => {
  if (expireRunning) {
    return 0;
  }
  expireRunning = true;

  try {
    const expired = await withTransaction(async (client) => {
      const rows = await ordersModel.findExpiredPendingOrders({ limit: 20 }, client);
      const results = [];

      for (const order of rows) {
        await paymentsModel.markExpiredForOrder(order.id, client);
        const cancelled = await ordersModel.markOrderCancelled(
          order.id,
          { paymentStatus: 'failed' },
          client,
        );
        if (!cancelled) {
          continue;
        }

        const items = await ordersModel.findOrderItems(order.id, client);
        for (const item of items) {
          await catalogService.restoreStock(item.product_id, Number(item.quantity), client);
        }

        await cartService.restoreCartItems(
          {
            cartId: order.cart_id,
            userId: order.user_id,
            items,
          },
          client,
        );

        await ordersModel.createStatusHistory(
          {
            id: newId(),
            orderId: order.id,
            fromStatus: order.status,
            toStatus: 'cancelled',
            note: 'Payment window expired',
          },
          client,
        );

        results.push(order.id);
      }

      return results;
    });

    for (const orderId of expired) {
      void sendCancelledNotification(orderId, false);
    }

    return expired.length;
  } catch (error) {
    console.error('Payment expiry sweep failed', error);
    return 0;
  } finally {
    expireRunning = false;
  }
};

const handleWebhook = async ({ rawBody, signature, eventId, log }) => {
  requireRazorpay();

  let valid = false;
  try {
    valid = payments.verifyWebhookSignature(rawBody, signature);
  } catch (error) {
    console.error('Webhook signature check failed', error);
  }
  if (!valid) {
    throw ApiError.badRequest('Invalid webhook signature');
  }

  let body;
  try {
    body = JSON.parse(rawBody.toString());
  } catch {
    throw ApiError.badRequest('Invalid webhook payload');
  }

  const eventType = body.event;
  const uniqueEventId = eventId || crypto.createHash('sha256').update(rawBody).digest('hex');

  let outcome;
  try {
    outcome = await withTransaction(async (client) => {
      const inserted = await paymentsModel.insertWebhookEvent(
        {
          id: newId(),
          eventId: uniqueEventId,
          eventType,
          payload: body,
        },
        client,
      );

      if (!inserted) {
        return { duplicate: true, changed: false, eventType };
      }

      const paymentEntity =
        body.payload?.payment?.entity || body.payload?.order?.entity?.payments?.[0] || null;

      let result = { changed: false, orderId: null, lateCapture: false };
      if (paymentEntity?.order_id) {
        const payment = await paymentsModel.findByProviderOrderId(paymentEntity.order_id, client, {
          forUpdate: true,
        });

        if (payment) {
          const captureEvent = eventType === 'payment.captured' || eventType === 'order.paid';
          const amountMatches =
            paymentEntity.amount === undefined ||
            Number(paymentEntity.amount) === Number(payment.amount_paise);
          const currencyMatches =
            paymentEntity.currency === undefined || paymentEntity.currency === payment.currency;

          if (captureEvent && (!amountMatches || !currencyMatches)) {
            if (log) {
              log.error(
                { eventType, paymentId: payment.id, paymentEntity },
                'Payment webhook amount mismatch',
              );
            } else {
              console.error('Payment webhook amount mismatch', {
                eventType,
                paymentId: payment.id,
              });
            }
          } else if (captureEvent) {
            result = await applyCapturedInTransaction(
              {
                payment,
                providerPaymentId: paymentEntity.id,
                method: paymentEntity.method,
              },
              client,
            );
          } else if (eventType === 'payment.failed') {
            const failed = await applyFailedInTransaction(
              {
                payment,
                providerPaymentId: paymentEntity.id,
                failureCode: paymentEntity.error_code,
                failureDescription: paymentEntity.error_description,
              },
              client,
            );
            result = { ...failed, lateCapture: false };
          } else if (eventType === 'payment.authorized') {
            const authorized = await applyAuthorizedInTransaction(
              {
                payment,
                providerPaymentId: paymentEntity.id,
                method: paymentEntity.method,
              },
              client,
            );
            result = { ...authorized, lateCapture: false };
          }
        }
      }

      await paymentsModel.markWebhookProcessed(inserted.id, client);
      return {
        duplicate: false,
        ...result,
        eventType,
        providerOrderId: paymentEntity?.order_id || null,
        providerPaymentId: paymentEntity?.id || null,
      };
    });
  } catch (error) {
    if (log) {
      log.error({ err: error, eventType }, 'Payment webhook processing failed');
    } else {
      console.error('Payment webhook processing failed', error);
    }
    throw error;
  }

  if (outcome.duplicate) {
    return outcome;
  }

  if (outcome.lateCapture && outcome.providerOrderId) {
    const payment = await paymentsModel.findByProviderOrderId(outcome.providerOrderId);
    if (payment) {
      await refundLateCapture({
        payment,
        providerPaymentId: outcome.providerPaymentId,
      });
    }
  } else if (outcome.changed && outcome.orderId) {
    if (outcome.eventType === 'payment.captured' || outcome.eventType === 'order.paid') {
      void sendPaidNotification(outcome.orderId, outcome.providerPaymentId);
    } else if (outcome.eventType === 'payment.failed') {
      void sendFailedNotification(outcome.orderId);
    }
  }

  return outcome;
};

module.exports = {
  createPaymentForOrder,
  verifyPayment,
  cancelOrder,
  expirePendingOrders,
  handleWebhook,
  assertPaymentAmountSupported,
};
