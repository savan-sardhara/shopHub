const ApiError = require('../../utils/ApiError');
const { withTransaction } = require('../../config/db');
const { newId } = require('../../utils/id');
const { MAX_CART_QUANTITY } = require('../../utils/pricing');
const catalogService = require('../catalog/service');
const cartModel = require('./model');
const { presentCart, emptyCart } = require('./presenter');
const { createGuestToken, hashGuestToken, CART_GUEST_TTL_MS } = require('./cookie');

const MAX_CART_ITEMS = 50;

const guestExpiresAt = () => new Date(Date.now() + CART_GUEST_TTL_MS);

const mergeGuestCart = async (userCart, guestCart, client) => {
  const [userItems, guestItems] = await Promise.all([
    cartModel.findCartItems(userCart.id, client),
    cartModel.findCartItems(guestCart.id, client),
  ]);

  const userItemByProduct = new Map(userItems.map((item) => [item.product_id, item]));
  let itemCount = userItems.length;

  for (const guestItem of guestItems) {
    const existing = userItemByProduct.get(guestItem.product_id);
    const mergedQuantity = Math.min(
      MAX_CART_QUANTITY,
      Number(existing?.quantity || 0) + Number(guestItem.quantity),
    );

    if (!existing && itemCount >= MAX_CART_ITEMS) {
      continue;
    }

    await cartModel.upsertCartItem(
      {
        id: existing?.id || newId(),
        cartId: userCart.id,
        productId: guestItem.product_id,
        quantity: mergedQuantity,
      },
      client,
    );

    if (!existing) {
      itemCount += 1;
    }
  }
};

const resolveCart = async ({ userId, guestToken, create, lock }, client = null) => {
  const guestTokenHash = guestToken ? hashGuestToken(guestToken) : null;
  let cart = null;
  let newGuestToken = null;
  let guestMerged = false;

  if (userId) {
    cart = await cartModel.findUserCart(userId, client, { forUpdate: lock });

    if (guestTokenHash) {
      const guestCart = await cartModel.findGuestCart(guestTokenHash, client, {
        forUpdate: lock,
      });

      if (guestCart) {
        if (!cart) {
          cart = await cartModel.createCart({ id: newId(), userId }, client);
        }
        await mergeGuestCart(cart, guestCart, client);
        await cartModel.deleteCart(guestCart.id, client);
        guestMerged = true;
      }
    }

    if (!cart && create) {
      cart = await cartModel.createCart({ id: newId(), userId }, client);
    }
  } else if (guestTokenHash) {
    cart = await cartModel.findGuestCart(guestTokenHash, client, { forUpdate: lock });
  }

  if (!userId && !cart && create) {
    newGuestToken = createGuestToken();
    cart = await cartModel.createCart(
      {
        id: newId(),
        guestTokenHash: hashGuestToken(newGuestToken),
        expiresAt: guestExpiresAt(),
      },
      client,
    );
  } else if (!userId && cart && create) {
    cart = (await cartModel.touchCart(cart.id, { expiresAt: guestExpiresAt() }, client)) || cart;
  }

  return { cart, newGuestToken, guestMerged };
};

const loadCart = async (cart, client = null) => {
  if (!cart) {
    return emptyCart();
  }
  const items = await cartModel.findCartItems(cart.id, client);
  return presentCart(cart, items);
};

const getCart = async ({ userId, guestToken }) => {
  if (userId && guestToken) {
    return withTransaction(async (client) => {
      const resolved = await resolveCart({ userId, guestToken, create: false, lock: true }, client);
      return { ...resolved, cart: await loadCart(resolved.cart, client) };
    });
  }

  const resolved = await resolveCart({ userId, guestToken, create: false, lock: false });
  return { ...resolved, cart: await loadCart(resolved.cart) };
};

const addItem = async ({ userId, guestToken, productId, quantity }) =>
  withTransaction(async (client) => {
    const resolved = await resolveCart({ userId, guestToken, create: true, lock: true }, client);
    const cart = resolved.cart;
    const product = await catalogService.getProductForCart(productId, client);
    const stockQuantity = Number(product.stock_quantity);

    if (stockQuantity <= 0) {
      throw ApiError.conflict('This piece is out of stock');
    }

    const existing = await cartModel.findCartItemByProduct(cart.id, productId, client);
    const nextQuantity = Number(existing?.quantity || 0) + quantity;

    if (nextQuantity > MAX_CART_QUANTITY) {
      throw ApiError.badRequest(`You can add up to ${MAX_CART_QUANTITY} of this piece`);
    }
    if (nextQuantity > stockQuantity) {
      throw ApiError.conflict(`Only ${stockQuantity} available`);
    }

    if (existing) {
      await cartModel.updateCartItemQuantity(
        { cartId: cart.id, itemId: existing.id, quantity: nextQuantity },
        client,
      );
    } else {
      const itemCount = await cartModel.countCartItems(cart.id, client);
      if (itemCount >= MAX_CART_ITEMS) {
        throw ApiError.badRequest(`Your bag can hold up to ${MAX_CART_ITEMS} different pieces`);
      }
      await cartModel.insertCartItem(
        {
          id: newId(),
          cartId: cart.id,
          productId,
          quantity: nextQuantity,
        },
        client,
      );
    }

    return { ...resolved, cart: await loadCart(cart, client) };
  });

const updateItem = async ({ userId, guestToken, itemId, quantity }) =>
  withTransaction(async (client) => {
    const resolved = await resolveCart({ userId, guestToken, create: true, lock: true }, client);
    const cart = resolved.cart;
    const item = await cartModel.findCartItemById(cart.id, itemId, client);
    if (!item) {
      throw ApiError.notFound('Bag item not found');
    }

    const product = await catalogService.getProductForCart(item.product_id, client);
    const stockQuantity = Number(product.stock_quantity);
    if (quantity > stockQuantity) {
      throw ApiError.conflict(
        stockQuantity > 0 ? `Only ${stockQuantity} available` : 'This piece is out of stock',
      );
    }

    await cartModel.updateCartItemQuantity({ cartId: cart.id, itemId, quantity }, client);
    return { ...resolved, cart: await loadCart(cart, client) };
  });

const removeItem = async ({ userId, guestToken, itemId }) =>
  withTransaction(async (client) => {
    const resolved = await resolveCart({ userId, guestToken, create: true, lock: true }, client);
    const cart = resolved.cart;
    const deleted = await cartModel.deleteCartItem(cart.id, itemId, client);
    if (!deleted) {
      throw ApiError.notFound('Bag item not found');
    }
    return { ...resolved, cart: await loadCart(cart, client) };
  });

const clearCart = async ({ userId, guestToken }) =>
  withTransaction(async (client) => {
    const resolved = await resolveCart({ userId, guestToken, create: false, lock: true }, client);
    if (!resolved.cart) {
      return { cart: emptyCart(), newGuestToken: null, guestMerged: false };
    }

    if (userId) {
      await cartModel.clearCartItems(resolved.cart.id, client);
    } else {
      await cartModel.deleteCart(resolved.cart.id, client);
    }

    return { ...resolved, cart: emptyCart() };
  });

const getCartForCheckout = async (userId, guestToken, client, { itemIds } = {}) => {
  const resolved = await resolveCart({ userId, guestToken, create: false, lock: true }, client);
  if (!resolved.cart) {
    throw ApiError.badRequest('Your bag is empty');
  }

  const allItems = await cartModel.findCartItems(resolved.cart.id, client);
  if (allItems.length === 0) {
    throw ApiError.badRequest('Your bag is empty');
  }

  let items = allItems;
  if (Array.isArray(itemIds)) {
    const selectedIds = [...new Set(itemIds)];
    if (selectedIds.length === 0) {
      throw ApiError.badRequest('Select at least one piece to check out');
    }

    items = allItems.filter((item) => selectedIds.includes(item.id));
    if (items.length !== selectedIds.length) {
      throw ApiError.badRequest('Some selected pieces are no longer in your bag');
    }
  }

  const unavailable = items.find(
    (item) =>
      item.product_status !== 'active' ||
      Number(item.stock_quantity) < 1 ||
      Number(item.quantity) > Number(item.stock_quantity),
  );
  if (unavailable) {
    throw ApiError.conflict(
      `${unavailable.product_title} is no longer available in the requested quantity`,
    );
  }

  return { ...resolved, items };
};

const clearCheckedOutCart = async (cartId, client, itemIds) => {
  if (Array.isArray(itemIds) && itemIds.length > 0) {
    await cartModel.deleteCartItems(cartId, [...new Set(itemIds)], client);
    return;
  }
  await cartModel.clearCartItems(cartId, client);
};

const restoreCartItems = async ({ cartId, userId, items }, client) => {
  let cart = cartId ? await cartModel.findCartById(cartId, client, { forUpdate: true }) : null;
  if (!cart || cart.user_id !== userId) {
    cart = await cartModel.findUserCart(userId, client, { forUpdate: true });
  }
  if (!cart) {
    cart = await cartModel.createCart({ id: newId(), userId }, client);
  }

  for (const item of items) {
    await cartModel.addCartItemQuantity(
      {
        id: newId(),
        cartId: cart.id,
        productId: item.product_id,
        quantity: Number(item.quantity),
      },
      client,
    );
  }

  return cart;
};

module.exports = {
  getCart,
  addItem,
  updateItem,
  removeItem,
  clearCart,
  getCartForCheckout,
  clearCheckedOutCart,
  restoreCartItems,
};
