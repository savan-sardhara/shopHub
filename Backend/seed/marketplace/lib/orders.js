const { newId } = require('../../../src/utils/id');
const { calculateTotals } = require('../../../src/utils/pricing');
const { bulkInsert } = require('./db');
const { addHours, addMinutes, clampToNow } = require('./dates');
const { createRng, randomInt, chance, pick, shuffle, weightedPick, sampleUnique } = require('./random');
const config = require('../config');
const { customerCancelReasons } = require('../data/returns');

const statusMix = (ageDays) => {
  if (ageDays >= 30) {
    return [
      { status: 'delivered', weight: 86 },
      { status: 'cancelled', weight: 12 },
      { status: 'shipped', weight: 2 },
    ];
  }
  if (ageDays >= 14) {
    return [
      { status: 'delivered', weight: 72 },
      { status: 'cancelled', weight: 10 },
      { status: 'shipped', weight: 8 },
      { status: 'packed', weight: 4 },
      { status: 'confirmed', weight: 3 },
      { status: 'placed', weight: 3 },
    ];
  }
  if (ageDays >= 7) {
    return [
      { status: 'delivered', weight: 35 },
      { status: 'shipped', weight: 28 },
      { status: 'packed', weight: 18 },
      { status: 'confirmed', weight: 12 },
      { status: 'placed', weight: 4 },
      { status: 'cancelled', weight: 3 },
    ];
  }
  if (ageDays >= 3) {
    return [
      { status: 'shipped', weight: 30 },
      { status: 'packed', weight: 32 },
      { status: 'confirmed', weight: 22 },
      { status: 'placed', weight: 10 },
      { status: 'cancelled', weight: 6 },
    ];
  }
  if (ageDays >= 1) {
    return [
      { status: 'confirmed', weight: 38 },
      { status: 'packed', weight: 35 },
      { status: 'placed', weight: 24 },
      { status: 'cancelled', weight: 3 },
    ];
  }
  return [
    { status: 'placed', weight: 45 },
    { status: 'confirmed', weight: 45 },
    { status: 'packed', weight: 10 },
  ];
};

const buildTimeline = ({ rng, placedAt, status, now }) => {
  const timeline = {
    placedAt,
    confirmedAt: addMinutes(placedAt, randomInt(rng, 20, 180)),
    packedAt: null,
    shippedAt: null,
    deliveredAt: null,
    cancelledAt: null,
  };
  timeline.packedAt = addHours(timeline.confirmedAt, randomInt(rng, 2, 24));
  timeline.shippedAt = addHours(timeline.packedAt, randomInt(rng, 6, 36));
  timeline.deliveredAt = addHours(timeline.shippedAt, randomInt(rng, 24, 96));
  timeline.cancelledAt = addHours(placedAt, randomInt(rng, 1, 36));

  const order = ['placed', 'confirmed', 'packed', 'shipped', 'delivered'];
  let resolved = status;
  if (resolved === 'cancelled') {
    if (timeline.cancelledAt > now) {
      resolved = 'placed';
    }
  } else {
    let index = order.indexOf(resolved);
    while (index > 0) {
      const event =
        order[index] === 'confirmed'
          ? timeline.confirmedAt
          : order[index] === 'packed'
            ? timeline.packedAt
            : order[index] === 'shipped'
              ? timeline.shippedAt
              : timeline.deliveredAt;
      if (event <= now) {
        break;
      }
      index -= 1;
    }
    resolved = order[Math.max(0, index)];
  }

  const stageIndex = { placed: 0, confirmed: 1, packed: 2, shipped: 3, delivered: 4 }[
    resolved
  ];
  if (stageIndex !== undefined) {
    if (stageIndex < 1) timeline.confirmedAt = null;
    if (stageIndex < 2) timeline.packedAt = null;
    if (stageIndex < 3) timeline.shippedAt = null;
    if (stageIndex < 4) timeline.deliveredAt = null;
    timeline.cancelledAt = null;
  }
  if (resolved === 'cancelled') {
    timeline.confirmedAt =
      !timeline.confirmedAt ||
      timeline.confirmedAt > now ||
      timeline.confirmedAt >= timeline.cancelledAt
        ? null
        : timeline.confirmedAt;
  }
  for (const key of ['confirmedAt', 'packedAt', 'shippedAt', 'deliveredAt', 'cancelledAt']) {
    timeline[key] = clampToNow(timeline[key], now);
  }
  return { status: resolved, timeline };
};

const paymentMethod = (rng) =>
  weightedPick(rng, [
    { value: 'upi', weight: 56 },
    { value: 'card', weight: 30 },
    { value: 'netbanking', weight: 9 },
    { value: 'wallet', weight: 5 },
  ]).value;

const providerId = (prefix, id) => `${prefix}_${id.replace(/-/g, '').slice(0, 28)}`;

const statusHistoryRows = ({ orderId, status, timeline, userId, now }) => {
  const rows = [];
  const push = (fromStatus, toStatus, at, note) => {
    if (!at || at > now) {
      return;
    }
    rows.push({
      id: newId(),
      order_id: orderId,
      from_status: fromStatus,
      to_status: toStatus,
      note,
      created_by: userId,
      created_at: at,
    });
  };

  push(null, 'placed', timeline.placedAt, 'Order placed');
  if (status === 'cancelled') {
    if (timeline.confirmedAt) {
      push('placed', 'confirmed', timeline.confirmedAt, 'Payment confirmed');
    }
    push(timeline.confirmedAt ? 'confirmed' : 'placed', 'cancelled', timeline.cancelledAt, 'Order cancelled');
    return rows;
  }

  const stages = [
    ['confirmed', timeline.confirmedAt, 'Payment confirmed'],
    ['packed', timeline.packedAt, 'Order packed by seller'],
    ['shipped', timeline.shippedAt, 'Order handed to courier'],
    ['delivered', timeline.deliveredAt, 'Order delivered'],
  ];
  let previous = 'placed';
  for (const [next, at, note] of stages) {
    if (!at || at > now) {
      break;
    }
    push(previous, next, at, note);
    previous = next;
    if (next === status) {
      break;
    }
  }
  return rows;
};

const pickProductsForOrder = ({ rng, products, customer, placedAt }) => {
  const available = products.filter(
    (product) => product.status === 'active' && product.created_at <= placedAt,
  );
  if (available.length === 0) {
    return [];
  }
  const affinity = available.filter((product) =>
    customer.affinity.includes(product.storeCategorySlug),
  );
  const primaryPool = affinity.length > 0 && chance(rng, 0.6) ? affinity : available;
  const first = pick(rng, primaryPool);
  const chosen = [first];
  const count = chance(rng, 0.18) ? 3 : chance(rng, 0.42) ? 2 : 1;
  while (chosen.length < count) {
    const candidates = available.filter(
      (product) => !chosen.some((existing) => existing.id === product.id),
    );
    if (candidates.length === 0) {
      break;
    }
    const preferred = candidates.filter((product) =>
      customer.affinity.includes(product.storeCategorySlug),
    );
    chosen.push(pick(rng, preferred.length > 0 && chance(rng, 0.55) ? preferred : candidates));
  }
  return chosen;
};

const seedOrders = async ({ client, identities, catalog, now, logger }) => {
  if (!config.seedOrders) {
    logger.step('Skipping orders, reviews and returns (SEED_ORDERS=false)');
    return { orders: [], orderItems: [], payments: [], refunds: [], statusHistory: [], byOrder: new Map() };
  }

  const rng = createRng(config.randomSeed + 101);
  const products = catalog.products.map((product, index) => ({
    ...product,
    manifest: catalog.dataset.products[index],
    imageKey: catalog.images.find(
      (image) => image.product_id === product.id && image.position === 0,
    )?.storage_key,
  }));
  const productById = new Map(products.map((product) => [product.id, product]));

  const buyers = identities.customers
    .flatMap((customer) => Array.from({ length: customer.orderTarget }, () => customer))
    .filter(Boolean);

  const orders = [];
  const orderItems = [];
  const payments = [];
  const refunds = [];
  const statusHistory = [];
  const paymentByOrder = new Map();
  const ordersByCustomer = new Map();

  for (const customer of buyers) {
    const ageHours = 2 + Math.floor(Math.pow(rng(), 1.45) * config.historyDays * 24);
    const ageDays = ageHours / 24;
    const placedAt = new Date(now.getTime() - ageHours * 60 * 60 * 1000);
    placedAt.setUTCMinutes(randomInt(rng, 0, 59), randomInt(rng, 0, 59), 0);

    const chosen = pickProductsForOrder({ rng, products, customer, placedAt });
    if (chosen.length === 0) {
      continue;
    }

    const chosenStatus = weightedPick(rng, statusMix(ageDays)).status;
    const { status, timeline } = buildTimeline({
      rng,
      placedAt,
      status: chosenStatus,
      now,
    });

    const lines = chosen.map((product) => {
      const quantity =
        product.price_paise > 5000000 ? 1 : chance(rng, 0.16) ? 2 : chance(rng, 0.03) ? 3 : 1;
      return {
        product,
        quantity,
        lineTotal: product.price_paise * quantity,
      };
    });
    const subtotalPaise = lines.reduce((total, line) => total + line.lineTotal, 0);
    const totals = calculateTotals(subtotalPaise);
    const itemCount = lines.reduce((total, line) => total + line.quantity, 0);
    const orderId = newId();
    const orderNumber = `SH-${orderId.replace(/-/g, '').slice(-16).toUpperCase()}`;
    const address = pick(rng, identities.addressByCustomer.get(customer.id));
    const shippingAddress = {
      label: address.label,
      fullName: address.full_name,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2,
      city: address.city,
      state: address.state,
      postalCode: address.postal_code,
      country: address.country,
    };

    let paymentStatus = 'paid';
    if (status === 'cancelled') {
      paymentStatus = chance(rng, 0.9) ? 'refunded' : 'failed';
    } else if (status === 'placed' && chance(rng, 0.04)) {
      paymentStatus = 'failed';
    }

    const paymentAttemptId = newId();
    const attemptStatus =
      paymentStatus === 'paid' ? 'captured' : paymentStatus === 'refunded' ? 'refunded' : 'failed';
    const capturedAt =
      paymentStatus === 'failed' ? null : addMinutes(placedAt, randomInt(rng, 2, 14));
    const payment = {
      id: paymentAttemptId,
      order_id: orderId,
      provider: 'razorpay',
      provider_order_id: providerId('order_mk', paymentAttemptId),
      provider_payment_id:
        paymentStatus === 'failed' ? null : providerId('pay_mk', paymentAttemptId),
      amount_paise: totals.totalPaise,
      currency: 'INR',
      status: attemptStatus,
      method: paymentStatus === 'failed' ? null : paymentMethod(rng),
      failure_code: paymentStatus === 'failed' ? 'BAD_REQUEST_ERROR' : null,
      failure_description:
        paymentStatus === 'failed'
          ? 'The payment was declined by the issuing bank. Please try another method.'
          : null,
      captured_at: capturedAt,
      expires_at: addMinutes(placedAt, 15),
      created_at: placedAt,
      updated_at: capturedAt || placedAt,
    };
    payments.push(payment);
    paymentByOrder.set(orderId, payment);

    let latestAt =
      status === 'cancelled'
        ? timeline.cancelledAt
        : timeline.deliveredAt ||
          timeline.shippedAt ||
          timeline.packedAt ||
          timeline.confirmedAt ||
          placedAt;

    if (paymentStatus === 'refunded') {
      const refundAt = addHours(timeline.cancelledAt || placedAt, randomInt(rng, 6, 72));
      refunds.push({
        id: newId(),
        payment_id: paymentAttemptId,
        provider_refund_id: providerId('rfnd_mk', newId()),
        amount_paise: totals.totalPaise,
        status: 'processed',
        reason: 'Order cancelled before dispatch',
        created_by: identities.admin.id,
        processed_at: clampToNow(refundAt, now),
        created_at: clampToNow(addHours(timeline.cancelledAt || placedAt, 1), now),
      });
      latestAt = clampToNow(refundAt, now);
    }

    const order = {
      id: orderId,
      order_number: orderNumber,
      user_id: customer.id,
      status,
      payment_status: paymentStatus,
      currency: 'INR',
      subtotal_paise: totals.subtotalPaise,
      shipping_paise: totals.shippingPaise,
      total_paise: totals.totalPaise,
      item_count: itemCount,
      shipping_address: JSON.stringify(shippingAddress),
      placed_at: placedAt,
      created_at: placedAt,
      updated_at: latestAt,
      cart_id: null,
      payment_expires_at: null,
    };
    orders.push(order);
    ordersByCustomer.set(customer.id, (ordersByCustomer.get(customer.id) || []).concat(order));

    lines.forEach((line) => {
      orderItems.push({
        id: newId(),
        order_id: orderId,
        product_id: line.product.id,
        product_slug: line.product.slug,
        title: line.product.title,
        brand: line.product.brand,
        image_key: line.product.imageKey,
        unit_price_paise: line.product.price_paise,
        quantity: line.quantity,
        line_total_paise: line.lineTotal,
        created_at: placedAt,
      });
    });

    statusHistory.push(
      ...statusHistoryRows({
        orderId,
        status,
        timeline,
        userId: customer.id,
        now,
      }),
    );
  }

  await bulkInsert(
    client,
    'orders',
    [
      'id',
      'order_number',
      'user_id',
      'status',
      'payment_status',
      'currency',
      'subtotal_paise',
      'shipping_paise',
      'total_paise',
      'item_count',
      'shipping_address',
      'placed_at',
      'created_at',
      'updated_at',
      'cart_id',
      'payment_expires_at',
    ],
    orders,
  );

  await bulkInsert(
    client,
    'order_items',
    [
      'id',
      'order_id',
      'product_id',
      'product_slug',
      'title',
      'brand',
      'image_key',
      'unit_price_paise',
      'quantity',
      'line_total_paise',
      'created_at',
    ],
    orderItems,
  );

  await bulkInsert(
    client,
    'payments',
    [
      'id',
      'order_id',
      'provider',
      'provider_order_id',
      'provider_payment_id',
      'amount_paise',
      'currency',
      'status',
      'method',
      'failure_code',
      'failure_description',
      'captured_at',
      'expires_at',
      'created_at',
      'updated_at',
    ],
    payments,
  );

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

  await bulkInsert(
    client,
    'order_status_history',
    ['id', 'order_id', 'from_status', 'to_status', 'note', 'created_by', 'created_at'],
    statusHistory,
  );

  logger.step(
    `Created ${orders.length} orders, ${payments.length} payment attempts and ${refunds.length} refunds`,
  );

  return {
    orders,
    orderItems,
    payments,
    refunds,
    statusHistory,
    paymentByOrder,
    ordersByCustomer,
    productById,
  };
};

module.exports = { seedOrders, providerId, statusMix };
