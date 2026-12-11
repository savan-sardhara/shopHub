const ApiError = require('../../utils/ApiError');
const config = require('../../config/env');
const { withTransaction } = require('../../config/db');
const { newId } = require('../../utils/id');
const { buildMeta } = require('../../utils/pagination');
const { calculateTotals } = require('../../utils/pricing');
const cartService = require('../cart/service');
const catalogService = require('../catalog/service');
const usersService = require('../users/service');
const paymentsService = require('../payments/service');
const { presentPaymentSession } = require('../payments/presenter');
const ordersModel = require('./model');
const { presentOrder, presentOrderSummary } = require('./presenter');

const buildOrderNumber = (orderId) => `SH-${orderId.replace(/-/g, '').slice(0, 10).toUpperCase()}`;

const isPaymentRequired = () => config.payments.driver === 'razorpay';

const createOrder = async ({ user, guestToken, addressId, itemIds }) => {
  const paymentRequired = isPaymentRequired();
  const paymentExpiresAt = paymentRequired
    ? new Date(Date.now() + config.payments.holdMinutes * 60 * 1000)
    : null;

  const checkout = await withTransaction(async (client) => {
    const address = await usersService.getAddress(user.id, addressId, client);
    const cart = await cartService.getCartForCheckout(user.id, guestToken, client, { itemIds });
    const cartItems = cart.items;

    const subtotalPaise = cartItems.reduce(
      (total, item) => total + Number(item.price_paise) * Number(item.quantity),
      0,
    );
    const totals = calculateTotals(subtotalPaise);
    paymentsService.assertPaymentAmountSupported(totals.totalPaise);
    const itemCount = cartItems.reduce((total, item) => total + Number(item.quantity), 0);
    const orderId = newId();
    const status = paymentRequired ? 'pending_payment' : 'placed';

    for (const item of [...cartItems].sort((left, right) =>
      left.product_id.localeCompare(right.product_id),
    )) {
      await catalogService.reserveStock(item.product_id, Number(item.quantity), client);
    }

    const order = await ordersModel.createOrder(
      {
        id: orderId,
        orderNumber: buildOrderNumber(orderId),
        userId: user.id,
        status,
        paymentStatus: 'pending',
        currency: totals.currency,
        subtotalPaise: totals.subtotalPaise,
        shippingPaise: totals.shippingPaise,
        totalPaise: totals.totalPaise,
        itemCount,
        shippingAddress: {
          label: address.label,
          fullName: address.fullName,
          phone: address.phone,
          line1: address.line1,
          line2: address.line2,
          city: address.city,
          state: address.state,
          postalCode: address.postalCode,
          country: address.country,
        },
        cartId: cart.cart.id,
        paymentExpiresAt,
      },
      client,
    );

    const orderedItems = [];
    for (const item of cartItems) {
      const unitPricePaise = Number(item.price_paise);
      const quantity = Number(item.quantity);
      const orderedItem = await ordersModel.createOrderItem(
        {
          id: newId(),
          orderId,
          productId: item.product_id,
          productSlug: item.product_slug,
          title: item.product_title,
          brand: item.product_brand,
          imageKey: item.primary_image_key || null,
          unitPricePaise,
          quantity,
          lineTotalPaise: unitPricePaise * quantity,
        },
        client,
      );
      orderedItems.push(orderedItem);
    }

    const history = await ordersModel.createStatusHistory(
      {
        id: newId(),
        orderId,
        toStatus: status,
        note: paymentRequired ? 'Order created, awaiting payment' : 'Order placed',
        createdBy: user.id,
      },
      client,
    );

    await cartService.clearCheckedOutCart(cart.cart.id, client, itemIds);

    return {
      order,
      orderedItems,
      history,
      guestMerged: cart.guestMerged,
    };
  });

  let payment = null;
  if (paymentRequired) {
    try {
      const result = await paymentsService.createPaymentForOrder({
        order: checkout.order,
        user,
      });
      const currentOrder = await ordersModel.findOrderById(checkout.order.id);
      payment = presentPaymentSession({
        payment: result.payment,
        order: currentOrder || checkout.order,
        keyId: result.keyId,
        customer: result.customer,
      });
    } catch (error) {
      try {
        await paymentsService.cancelOrder({
          order: checkout.order,
          user,
          reason: 'Payment could not be started',
        });
      } catch (cancelError) {
        console.error('Failed to release order after payment start failure', cancelError);
      }
      throw error;
    }
  }

  return {
    order: presentOrder(checkout.order, checkout.orderedItems, [checkout.history]),
    payment,
    guestMerged: checkout.guestMerged,
  };
};

const listOrders = async (userId, filters) => {
  const { rows, total } = await ordersModel.findOrdersByUser({
    userId,
    limit: filters.limit,
    offset: (filters.page - 1) * filters.limit,
  });

  return {
    items: rows.map(presentOrderSummary),
    meta: buildMeta({ page: filters.page, limit: filters.limit, total }),
  };
};

const getOrder = async (userId, orderId) => {
  const order = await ordersModel.findOrderByIdForUser(orderId, userId);
  if (!order) {
    throw ApiError.notFound('Order not found');
  }

  const [items, history] = await Promise.all([
    ordersModel.findOrderItems(orderId),
    ordersModel.findStatusHistory(orderId),
  ]);

  return presentOrder(order, items, history);
};

const createPaymentSession = async ({ user, orderId }) => {
  const order = await ordersModel.findOrderByIdForUser(orderId, user.id);
  if (!order) {
    throw ApiError.notFound('Order not found');
  }

  const result = await paymentsService.createPaymentForOrder({ order, user });
  const currentOrder = await ordersModel.findOrderById(orderId);

  return {
    order: await getOrder(user.id, orderId),
    payment: presentPaymentSession({
      payment: result.payment,
      order: currentOrder || order,
      keyId: result.keyId,
      customer: result.customer,
    }),
  };
};

const verifyPayment = async ({ user, providerOrderId, paymentId, signature }) => {
  const result = await paymentsService.verifyPayment({
    userId: user.id,
    providerOrderId,
    paymentId,
    signature,
  });

  return getOrder(user.id, result.orderId);
};

const cancelOrder = async ({ user, orderId, reason }) => {
  const order = await ordersModel.findOrderByIdForUser(orderId, user.id);
  if (!order) {
    throw ApiError.notFound('Order not found');
  }

  await paymentsService.cancelOrder({ order, user, reason });
  return getOrder(user.id, orderId);
};

const expirePendingOrders = () => paymentsService.expirePendingOrders();

module.exports = {
  createOrder,
  listOrders,
  getOrder,
  createPaymentSession,
  verifyPayment,
  cancelOrder,
  expirePendingOrders,
};
