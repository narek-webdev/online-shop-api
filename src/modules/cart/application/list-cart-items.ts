import type { CartReader, CartQuery } from './cart-store.js';

export class ListCartItems {
  constructor(private readonly carts: Pick<CartReader, 'list'>) {}

  execute(userId: string, query: CartQuery) {
    return this.carts.list(userId, query);
  }
}
