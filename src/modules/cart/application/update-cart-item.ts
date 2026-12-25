import { available, priceLine, safeNumber, StaleCartItem, UnavailableItem } from '../domain/cart.js';
import type { CartTransactions, ItemVersion } from './cart-store.js';

export class UpdateCartItem {
  constructor(private readonly carts: CartTransactions) {}

  execute(userId: string, id: string, matches: ItemVersion, qty: number) {
    return this.carts.withItem(userId, id, async row => {
      if (!matches(row.current)) throw new StaleCartItem();
      if (!available(row.offer, qty)) throw new UnavailableItem();
      safeNumber(await row.otherTotal() + row.offer.price * BigInt(qty));
      return priceLine(await row.save(qty), row.offer);
    });
  }
}
