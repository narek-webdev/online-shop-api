import type { CartVersion, VersionLine } from '../../cart/application/cart-version.js';
import type { Order } from '../domain/order.js';

export type Selection = { cartVersion: string; itemIds: string[] };
type CheckoutLine = VersionLine & {
  shopId: string; productId: string; productTitle: string; variantAttributes: Record<string, string>;
};
type ShopGroup = { shopId: string; subtotal: bigint; lines: CheckoutLine[] };
export type CheckoutResult = { order: Order } | { conflict: 'stale-cart' | 'invalid-selection' | 'unavailable' | 'overflow' };
export type CheckoutCart = {
  id: string; lines: CheckoutLine[];
  place(groups: ShopGroup[], total: bigint): Promise<Order>;
};
export interface CheckoutStore {
  checkout(userId: string, key: string, input: Selection, work: (cart: CheckoutCart) => Promise<CheckoutResult>): Promise<CheckoutResult>;
}

export class Checkout {
  constructor(private readonly store: CheckoutStore, private readonly version: CartVersion) {}

  execute(userId: string, key: string, input: Selection) {
    return this.store.checkout(userId, key, input, async (cart): Promise<CheckoutResult> => {
      if (this.version.calculate(cart.id, cart.lines) !== input.cartVersion) return { conflict: 'stale-cart' };
      const byId = new Map(cart.lines.map(item => [item.id, item]));
      const groups = new Map<string, ShopGroup>();
      let total = 0n;
      for (const id of input.itemIds) {
        const line = byId.get(id);
        if (!line) return { conflict: 'invalid-selection' };
        byId.delete(id);
        if (!line.isAvailable) return { conflict: 'unavailable' };
        const amount = line.unitPrice * BigInt(line.qty);
        total += amount;
        if (total > BigInt(Number.MAX_SAFE_INTEGER)) return { conflict: 'overflow' };
        const group = groups.get(line.shopId) ?? { shopId: line.shopId, subtotal: 0n, lines: [] as CheckoutLine[] };
        group.lines.push(line);
        group.subtotal += amount;
        groups.set(line.shopId, group);
      }
      if (!groups.size) return { conflict: 'invalid-selection' };
      return { order: await cart.place([...groups.values()], total) };
    });
  }
}
