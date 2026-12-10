const ApiError = require('../../utils/ApiError');
const { newId } = require('../../utils/id');
const { withTransaction } = require('../../config/db');
const { buildMeta } = require('../../utils/pagination');
const { requireApprovedSeller } = require('../sellers/service');
const ordersModel = require('../orders/model');
const paymentsService = require('../payments/service');
const model = require('./model');
const {
  presentSellerOrder,
  presentSellerOrderSummary,
  presentSellerPayment,
  presentSellerRefund,
  presentSellerOrderStats,
} = require('./presenter');

const NEXT_STATUS = {
  placed: 'confirmed',
  confirmed: 'packed',
  packed: 'shipped',
  shipped: 'delivered',
};

const ensureFullOwnership = async (orderId, sellerId, client = null) => {
  const counts = await model.findSellerOrderLineCounts(orderId, sellerId, client);
  if (!counts || Number(counts.seller_line_count) === 0) {
    throw ApiError.notFound('Order not found');
  }
  if (Number(counts.seller_line_count) !== Number(counts.all_line_count)) {
    throw ApiError.badRequest(
      'This order includes other sellers. ShopHub support coordinates actions across the order.',
    );
  }
};

const listOrders = async (userId, filters) => {
  const seller = await requireApprovedSeller(userId);
  const { rows, total } = await model.listSellerOrders({
    sellerId: seller.id,
    status: filters.status,
    q: filters.q,
    limit: filters.limit,
    offset: (filters.page - 1) * filters.limit,
  });

  return {
    items: rows.map(presentSellerOrderSummary),
    meta: buildMeta({ page: filters.page, limit: filters.limit, total }),
  };
};

const getOrder = async (userId, orderId) => {
  const seller = await requireApprovedSeller(userId);
  const order = await model.findSellerOrder(orderId, seller.id);
  if (!order) {
    throw ApiError.notFound('Order not found');
  }

  const [items, history] = await Promise.all([
    model.findSellerOrderItems(orderId, seller.id),
    ordersModel.findStatusHistory(orderId),
  ]);

  return presentSellerOrder(order, items, history);
};

const getStats = async (userId) => {
  const seller = await requireApprovedSeller(userId);
  const stats = await model.getSellerOrderStats(seller.id);
  return presentSellerOrderStats(stats);
};

const listPayments = async (userId, filters) => {
  const seller = await requireApprovedSeller(userId);
  const { rows, total } = await model.listSellerPayments({
    sellerId: seller.id,
    status: filters.status,
    q: filters.q,
    limit: filters.limit,
    offset: (filters.page - 1) * filters.limit,
  });

  return {
    items: rows.map(presentSellerPayment),
    meta: buildMeta({ page: filters.page, limit: filters.limit, total }),
  };
};

const listRefunds = async (userId, filters) => {
  const seller = await requireApprovedSeller(userId);
  const { rows, total } = await model.listSellerRefunds({
    sellerId: seller.id,
    status: filters.status,
    q: filters.q,
    limit: filters.limit,
    offset: (filters.page - 1) * filters.limit,
  });

  return {
    items: rows.map(presentSellerRefund),
    meta: buildMeta({ page: filters.page, limit: filters.limit, total }),
  };
};

const updateOrderStatus = async (userId, orderId, input) =>
  withTransaction(async (client) => {
    const seller = await requireApprovedSeller(userId, client);
    const order = await model.findSellerOrderForUpdate(orderId, seller.id, client);
    if (!order) {
      throw ApiError.notFound('Order not found');
    }

    await ensureFullOwnership(orderId, seller.id, client);

    if (order.status === 'cancelled') {
      throw ApiError.conflict('Cancelled orders cannot be updated');
    }
    if (order.payment_status !== 'paid') {
      throw ApiError.conflict('Only paid orders can move to fulfilment');
    }
    if (NEXT_STATUS[order.status] !== input.status) {
      throw ApiError.conflict(
        `Order must move from ${order.status} to ${NEXT_STATUS[order.status] || 'no further status'}`,
      );
    }

    await model.updateSellerOrderStatus(orderId, input.status, client);
    await ordersModel.createStatusHistory(
      {
        id: newId(),
        orderId,
        fromStatus: order.status,
        toStatus: input.status,
        note: input.note || `Marked ${input.status} by seller`,
        createdBy: userId,
      },
      client,
    );

    const row = await model.findSellerOrder(orderId, seller.id, client);
    const items = await model.findSellerOrderItems(orderId, seller.id, client);
    const history = await ordersModel.findStatusHistory(orderId, client);
    return presentSellerOrder(row, items, history);
  });

const refundOrder = async (userId, orderId, input) => {
  const seller = await requireApprovedSeller(userId);
  const order = await model.findSellerOrder(orderId, seller.id);
  if (!order) {
    throw ApiError.notFound('Order not found');
  }

  await ensureFullOwnership(orderId, seller.id);

  if (order.status === 'cancelled') {
    throw ApiError.conflict('This order is already cancelled');
  }
  if (order.payment_status !== 'paid') {
    throw ApiError.conflict('Only paid orders can be refunded');
  }
  if (['shipped', 'delivered'].includes(order.status)) {
    throw ApiError.conflict(
      'Shipped or delivered orders need ShopHub support to coordinate the return and refund',
    );
  }

  await paymentsService.cancelOrder({
    order: {
      id: order.id,
      user_id: order.user_id,
      status: order.status,
      payment_status: order.payment_status,
    },
    user: { id: userId },
    reason: input.reason,
  });

  return getOrder(userId, orderId);
};

module.exports = {
  listOrders,
  getOrder,
  getStats,
  listPayments,
  listRefunds,
  updateOrderStatus,
  refundOrder,
};
