import { available, priceLine } from '../domain/cart.js';
import type { Addition, AddResult, CartAdder } from './cart-store.js';

export class AddCartItem {
  constructor(private readonly carts: CartAdder) {}

  execute(userId: string, key: string, input: Addition) {
    return this.carts.addOnce(userId, key, input, async (cart): Promise<AddResult> => {
      if (await cart.duplicate()) return { conflict: 'duplicate' };
      const offer = await cart.offer();
      if (!offer || !available(offer, input.qty)) return { conflict: 'unavailable' };
      const total = await cart.currentTotal() + offer.price * BigInt(input.qty);
      if (total > BigInt(Number.MAX_SAFE_INTEGER)) return { conflict: 'overflow' };
      return { item: priceLine(await cart.insert(), offer) };
    });
  }
}
