import type { CartReader } from './cart-store.js';

export class GetCart {
  constructor(private readonly carts: Pick<CartReader, 'get'>) {}

  execute(userId: string) {
    return this.carts.get(userId);
  }
}
