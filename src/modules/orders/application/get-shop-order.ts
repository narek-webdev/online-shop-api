import type { OrderReader } from './order-store.js';

export class GetShopOrder {
  constructor(private readonly store: Pick<OrderReader, 'shopOrder'>) {}

  execute(userId: string, id: string) {
    return this.store.shopOrder(userId, id);
  }
}
