import { InvalidFulfillment, nextStep, StaleShopOrder, type ShopOrder, type Step } from '../domain/order.js';
import type { FulfillmentStore } from './order-store.js';

export class AdvanceFulfillment {
  constructor(private readonly store: FulfillmentStore) {}

  execute(userId: string, id: string, matches: (row: ShopOrder) => boolean, status: Step) {
    return this.store.withShopOrder(userId, id, row => {
      if (!matches(row.current)) throw new StaleShopOrder();
      const expected = nextStep(row.current);
      if (expected !== status) throw new InvalidFulfillment(row.current.paid, expected);
      return row.advance(status);
    });
  }
}
