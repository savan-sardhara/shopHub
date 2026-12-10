const { newId } = require('../../../src/utils/id');
const { bulkInsert } = require('./db');
const { addDays, addHours, clampToNow } = require('./dates');
const { createRng, chance, pick, shuffle } = require('./random');
const { reasonsByCategory, sellerNotes } = require('../data/returns');
const { providerId } = require('./orders');
const config = require('../config');

const seedReturns = async ({ client, identities, catalog, orderData, now, logger }) => {
  if (!config.seedOrders) {
    return { returns: [], refunds: [] };
  }
  if (!config.seedReturns) {
    logger.step('Skipping return scenarios (SEED_RETURNS=false)');
    return { returns: [], refunds: [] };
  }

  const rng = createRng(config.randomSeed + 202);
  const products = new Map(
    catalog.products.map((product, index) => [
      product.id,
      { ...product, manifest: catalog.dataset.products[index] },
    ]),
  );
  const orders = new Map(orderData.orders.map((order) => [order.id, order]));
  const itemsByOrder = new Map();
  for (const item of orderData.orderItems) {
    itemsByOrder.set(item.order_id, (itemsByOrder.get(item.order_id) || []).concat(item));
  }
  const sellerByStoreId = new Map(identities.sellers.map((seller) => [seller.storeId, seller]));

  const deliveredOrders = orderData.orders.filter((order) => order.status === 'delivered');
  const candidateOrders = shuffle(rng, deliveredOrders).slice(0, 26);

  const refundedByPayment = new Map();
  for (const refund of orderData.refunds) {
    refundedByPayment.set(
      refund.payment_id,
      (refundedByPayment.get(refund.payment_id) || 0) + Number(refund.amount_paise),
    );
  }

  const returns = [];
  const refunds = [];

  for (const order of candidateOrders) {
    const items = itemsByOrder.get(order.id) || [];
    if (items.length === 0) {
      continue;
    }
    const deliveredHistory = orderData.statusHistory.find(
      (row) => row.order_id === order.id && row.to_status === 'delivered',
    );
    const deliveredAt = deliveredHistory?.created_at;
    if (!deliveredAt) {
      continue;
    }

    const daysSinceDelivery = (now - deliveredAt) / (24 * 60 * 60 * 1000);
    if (daysSinceDelivery < 4) {
      continue;
    }

    const item = pick(rng, items);
    const product = products.get(item.product_id);
    const seller = sellerByStoreId.get(product?.seller_id);
    if (!product || !seller) {
      continue;
    }

    const requestedAt = clampToNow(addDays(deliveredAt, 1 + Math.floor(rng() * 4)), now);
    if (requestedAt > now) {
      continue;
    }

    const reasonPool = reasonsByCategory[product.storeCategorySlug] || reasonsByCategory.electronics;
    const reason = pick(rng, reasonPool);
    const refundAmount = Number(item.unit_price_paise) * Number(item.quantity);

    let status = 'requested';
    if (daysSinceDelivery > 9) {
      const roll = rng();
      status = roll < 0.5 ? 'refunded' : roll < 0.76 ? 'rejected' : 'approved';
    } else if (daysSinceDelivery > 6) {
      status = chance(rng, 0.7) ? 'refunded' : 'requested';
    }

    const reviewedAt =
      status === 'requested'
        ? null
        : clampToNow(addHours(requestedAt, 4 + Math.floor(rng() * 32)), now);
    if (status !== 'requested' && (!reviewedAt || reviewedAt > now)) {
      status = 'requested';
    }

    let refundAt = null;
    if (status === 'refunded') {
      refundAt = clampToNow(addDays(reviewedAt, 1 + Math.floor(rng() * 3)), now);
      if (!refundAt || refundAt > now) {
        status = 'approved';
      }
    }

    const returnId = newId();
    const returnNumber = `RT-${returnId.replace(/-/g, '').slice(-16).toUpperCase()}`;
    let refundId = null;

    if (status === 'refunded') {
      const payment = orderData.paymentByOrder.get(order.id);
      if (!payment) {
        status = 'approved';
      } else {
        refundId = newId();
        refunds.push({
          id: refundId,
          payment_id: payment.id,
          provider_refund_id: providerId('rfnd_mk', refundId),
          amount_paise: refundAmount,
          status: 'processed',
          reason: `Return ${returnNumber}: ${reason.reason}`,
          created_by: identities.sellers.find((sellerRow) => sellerRow.storeId === product.seller_id)
            ?.id,
          processed_at: refundAt,
          created_at: clampToNow(addHours(reviewedAt, 1), now),
        });

        const previous = refundedByPayment.get(payment.id) || 0;
        const total = previous + refundAmount;
        refundedByPayment.set(payment.id, total);
        if (total >= Number(payment.amount_paise)) {
          await client.query(
            "UPDATE payments SET status = 'refunded', updated_at = $2 WHERE id = $1",
            [payment.id, refundAt],
          );
          await client.query(
            "UPDATE orders SET payment_status = 'refunded', updated_at = $2 WHERE id = $1",
            [order.id, refundAt],
          );
        }
      }
    }

    const resolutionNote =
      status === 'requested'
        ? null
        : status === 'rejected'
          ? pick(rng, sellerNotes.rejected)
          : status === 'approved'
            ? pick(rng, sellerNotes.approved)
            : pick(rng, sellerNotes.refunded);

    returns.push({
      id: returnId,
      return_number: returnNumber,
      order_id: order.id,
      order_item_id: item.id,
      user_id: order.user_id,
      seller_id: product.seller_id,
      product_id: product.id,
      quantity: item.quantity,
      reason: reason.reason,
      comment: reason.comment,
      status,
      resolution_note: resolutionNote,
      refund_amount_paise: refundAmount,
      refund_id: refundId,
      reviewed_at: status === 'requested' ? null : reviewedAt,
      refunded_at: status === 'refunded' ? refundAt : null,
      created_at: requestedAt,
      updated_at: refundAt || reviewedAt || requestedAt,
    });
  }

  if (refunds.length > 0) {
    await bulkInsert(
      client,
      'refunds',
      [
        'id',
        'payment_id',
        'provider_refund_id',
        'amount_paise',
        'status',
        'reason',
        'created_by',
        'processed_at',
        'created_at',
      ],
      refunds,
    );
  }

  if (returns.length > 0) {
    await bulkInsert(
      client,
      'return_requests',
      [
        'id',
        'return_number',
        'order_id',
        'order_item_id',
        'user_id',
        'seller_id',
        'product_id',
        'quantity',
        'reason',
        'comment',
        'status',
        'resolution_note',
        'refund_amount_paise',
        'refund_id',
        'reviewed_at',
        'refunded_at',
        'created_at',
        'updated_at',
      ],
      returns,
    );
  }

  logger.step(
    `Created ${returns.length} return requests (${returns.filter((row) => row.status === 'refunded').length} refunded)`,
  );
  return { returns, refunds, refundedByPayment };
};

module.exports = { seedReturns };
