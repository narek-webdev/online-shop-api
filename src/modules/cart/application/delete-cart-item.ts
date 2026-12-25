import { StaleCartItem } from '../domain/cart.js';
import type { CartTransactions, ItemVersion } from './cart-store.js';

export class DeleteCartItem {
  constructor(private readonly carts: CartTransactions) {}

  execute(userId: string, id: string, matches: ItemVersion) {
    return this.carts.withItem(userId, id, row => {
      if (!matches(row.current)) throw new StaleCartItem();
      return row.remove();
    });
  }
}
