import type { CartReader } from './cart-store.js';

export class GetCartItem {
  constructor(private readonly carts: Pick<CartReader, 'find'>) {}

  execute(userId: string, id: string) {
    return this.carts.find(userId, id);
  }
}
