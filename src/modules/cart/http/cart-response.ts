import { entityTag, link, pageLinks } from '../../../shared/http/representation.js';
import type { CartQuery } from '../application/cart-store.js';
import { safeNumber, type Cart, type CartItem } from '../domain/cart.js';

export const cartPath = '/users/me/cart';
export const itemsPath = cartPath + '/items';
export const mergePatch = 'application/merge-patch+json';
const qty = { name: 'qty', type: 'integer', required: true };
const headers = [{ name: 'If-Match', required: true }];
const add = {
  rel: 'add-item', href: '/api/v1' + itemsPath, method: 'POST', content_type: 'application/json',
  fields: [{ name: 'variant_id', type: 'string', required: true }, qty],
  headers: [{ name: 'Idempotency-Key', required: true }],
};

export function cartResponse(cart: Cart) {
  return {
    data: {
      id: cart.id, created_at: cart.createdAt, updated_at: cart.updatedAt, user_id: cart.userId,
      items_count: cart.itemsCount, version: cart.version, total_amount: cart.totalAmount,
    },
    links: [link('self', cartPath), link('items', itemsPath), link('orders', '/orders')],
    actions: cart.itemsCount ? [add, {
      rel: 'checkout', href: '/api/v1/orders', method: 'POST', content_type: 'application/json',
      fields: [{ name: 'cart_version', type: 'string', required: true }, { name: 'item_ids', type: 'array', required: true }],
      headers: [{ name: 'Idempotency-Key', required: true }],
    }] : [add],
  };
}

export function itemResponse(item: CartItem) {
  const path = itemsPath + '/' + item.id;
  const href = '/api/v1' + path;
  return {
    data: {
      id: item.id, created_at: item.createdAt, updated_at: item.updatedAt, cart_id: item.cartId,
      product_id: item.productId, variant_id: item.variantId, shop_id: item.shopId,
      qty: item.qty, unit_price: safeNumber(item.unitPrice), amount: safeNumber(item.amount), is_available: item.isAvailable,
    },
    links: [link('self', path), link('cart', cartPath), link('variant', '/variants/' + item.variantId)],
    actions: [
      { rel: 'update', href, method: 'PATCH', content_type: mergePatch, fields: [qty], headers },
      { rel: 'delete', href, method: 'DELETE', content_type: null, fields: [], headers },
    ],
  };
}

export function itemTag(item: CartItem) {
  // A later price increase can make a line too large for JSON. Keep it removable.
  if (item.amount > BigInt(Number.MAX_SAFE_INTEGER)) {
    return entityTag({ ...item, amount: item.amount.toString(), unitPrice: item.unitPrice.toString() });
  }
  return entityTag(itemResponse(item));
}

export function collection(query: CartQuery, items: CartItem[], next: string | null) {
  const params = new URLSearchParams({ limit: String(query.limit), sort: query.sort });
  const links = pageLinks(itemsPath, query, params, next, [link('cart', cartPath)]);
  return {
    data: items.map(itemResponse), links, actions: [add],
    page: { limit: query.limit, next_cursor: next },
  };
}
