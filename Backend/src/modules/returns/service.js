const ApiError = require('../../utils/ApiError');
const { withTransaction } = require('../../config/db');
const { newId } = require('../../utils/id');
const { buildMeta } = require('../../utils/pagination');
const payments = require('../../infra/payments');
const catalogService = require('../catalog/service');
const ordersModel = require('../orders/model');
const paymentsModel = require('../payments/model');
const { requireApprovedSeller } = require('../sellers/service');
const model = require('./model');
const { presentReturn } = require('./presenter');

const buildReturnNumber = (returnId) =>
  `RT-${returnId.replace(/-/g, '').slice(0, 10).toUpperCase()}`;

const getOrderReturns = async (userId, orderId) => {
  const order = await ordersModel.findOrderByIdForUser(orderId, userId);
  if (!order) {
    throw ApiError.notFound('Order not found');
  }

  const rows = await model.findOrderReturns(orderId, userId);
  return rows.map(presentReturn);
};

const createReturn = async ({ userId, orderId, input }) =>
  withTransaction(async (client) => {
    const item = await model.findOrderItemForReturn(
      {
        orderId,
        orderItemId: input.orderItemId,
        userId,
      },
      client,
    );
    if (!item) {
      throw ApiError.notFound('Order item not found');
    }
    if (item.status !== 'delivered') {
      throw ApiError.conflict('Returns are available after the order is delivered');
    }
    if (!item.delivered_at) {
      throw ApiError.conflict('This order does not have a delivery date yet');
    }

    const windowDays = Number(item.return_window_days ?? 7);
    const deadline = new Date(item.delivered_at);
    deadline.setDate(deadline.getDate() + windowDays);
    if (new Date() > deadline) {
      throw ApiError.conflict('The return window for this item has closed');
    }

    const existing = await model.findExistingReturnForItem(item.order_item_id, client);
    if (existing) {
      throw ApiError.conflict(`A return request already exists for this item (${existing.return_number})`);
    }

    const quantity = Number(item.quantity);
    const refundAmountPaise = Number(item.unit_price_paise) * quantity;
    if (refundAmountPaise < 100) {
      throw ApiError.badRequest('The refund amount is below the payment minimum');
    }

    const returnId = newId();
    await model.createReturn(
      {
        id: returnId,
        returnNumber: buildReturnNumber(returnId),
        orderId,
        orderItemId: item.order_item_id,
        userId,
        sellerId: item.seller_id || null,
        productId: item.product_id,
        quantity,
        reason: input.reason,
        comment: input.comment,
        refundAmountPaise,
      },
      client,
    );

    const row = await model.findReturnById(returnId, client);
    return presentReturn(row);
  });

const applyStatus = async ({ returnId, sellerId = null, input }, client) => {
  const request = await model.findReturnForUpdate({ returnId, sellerId }, client);
  if (!request) {
    throw ApiError.notFound('Return request not found');
  }
  if (request.status === 'refunded') {
    throw ApiError.conflict('This return has already been refunded');
  }
  if (request.status !== 'requested') {
    throw ApiError.conflict('This return request has already been reviewed');
  }
  if (input.status === 'rejected' && !input.note) {
    throw ApiError.badRequest('Add a note explaining why the return was declined');
  }

  await model.updateReturnStatus(
    {
      returnId,
      status: input.status,
      resolutionNote: input.note || null,
    },
    client,
  );

  const row = await model.findReturnById(returnId, client);
  return presentReturn(row);
};

const updateSellerStatus = async (userId, returnId, input) =>
  withTransaction(async (client) => {
    const seller = await requireApprovedSeller(userId, client);
    return applyStatus({ returnId, sellerId: seller.id, input }, client);
  });

const updateAdminStatus = async (returnId, input) =>
  withTransaction((client) => applyStatus({ returnId, input }, client));

const refundReturn = async ({ userId = null, returnId, sellerId = null }) =>
  withTransaction(async (client) => {
    const request = await model.findReturnForUpdate({ returnId, sellerId }, client);
    if (!request) {
      throw ApiError.notFound('Return request not found');
    }
    if (request.status === 'refunded') {
      const existing = await model.findReturnById(returnId, client);
      return presentReturn(existing);
    }
    if (request.status !== 'approved') {
      throw ApiError.conflict('Approve the return before issuing the refund');
    }
    if (request.order_payment_status !== 'paid') {
      throw ApiError.conflict('This order does not have a refundable payment');
    }

    const payment = await paymentsModel.findCapturedByOrderId(request.order_id, client, {
      forUpdate: true,
    });
    if (!payment || !payment.provider_payment_id) {
      throw ApiError.conflict('The captured payment could not be found');
    }

    const alreadyRefunded = await model.sumRefundedForPayment(payment.id, client);
    if (alreadyRefunded + request.refund_amount_paise > payment.amount_paise) {
      throw ApiError.conflict('This refund would exceed the captured payment amount');
    }

    let refund;
    try {
      refund = await payments.refundPayment({
        paymentId: payment.provider_payment_id,
        amount: Number(request.refund_amount_paise),
        notes: {
          orderId: request.order_id,
          returnId: request.id,
          returnNumber: request.return_number,
          reason: request.reason,
        },
      });
    } catch (error) {
      console.error('Return refund failed', error);
      throw ApiError.badGateway('We could not process this refund. Please try again.');
    }

    const refundRow = await paymentsModel.createRefund(
      {
        id: newId(),
        paymentId: payment.id,
        providerRefundId: refund.id,
        amountPaise: refund.amount,
        status: refund.status === 'processed' ? 'processed' : 'pending',
        reason: `Return ${request.return_number}: ${request.reason}`,
        createdBy: userId,
        processedAt: refund.status === 'processed' ? new Date() : null,
      },
      client,
    );

    await model.attachRefund({ returnId, refundId: refundRow.id }, client);
    await catalogService.restoreStock(request.product_id, Number(request.quantity), client);

    const totalRefunded = alreadyRefunded + Number(refund.amount);
    if (totalRefunded >= Number(payment.amount_paise)) {
      await paymentsModel.markRefunded(payment.id, client);
      await ordersModel.markOrderPaymentRefunded(request.order_id, client);
    }

    const row = await model.findReturnById(returnId, client);
    return presentReturn(row);
  });

const refundSellerReturn = async (userId, returnId) => {
  const seller = await requireApprovedSeller(userId);
  return refundReturn({ userId, returnId, sellerId: seller.id });
};

const refundAdminReturn = async (userId, returnId) =>
  refundReturn({ userId, returnId });

const listSellerReturns = async (userId, filters) => {
  const seller = await requireApprovedSeller(userId);
  const { rows, total } = await model.listReturns({
    sellerId: seller.id,
    status: filters.status,
    q: filters.q,
    limit: filters.limit,
    offset: (filters.page - 1) * filters.limit,
  });

  return {
    items: rows.map(presentReturn),
    meta: buildMeta({ page: filters.page, limit: filters.limit, total }),
  };
};

const listAdminReturns = async (filters) => {
  const { rows, total } = await model.listReturns({
    status: filters.status,
    q: filters.q,
    limit: filters.limit,
    offset: (filters.page - 1) * filters.limit,
  });

  return {
    items: rows.map(presentReturn),
    meta: buildMeta({ page: filters.page, limit: filters.limit, total }),
  };
};

module.exports = {
  getOrderReturns,
  createReturn,
  updateSellerStatus,
  updateAdminStatus,
  refundSellerReturn,
  refundAdminReturn,
  listSellerReturns,
  listAdminReturns,
};
