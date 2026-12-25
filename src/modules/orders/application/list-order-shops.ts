import type { HistoryQuery } from '../../../shared/application/purchases.js';
import type { OrderReader } from './order-store.js';

export class ListOrderShops {
  constructor(private readonly store: Pick<OrderReader, 'shops'>) {}

  execute(userId: string, orderId: string, query: HistoryQuery) {
    return this.store.shops(userId, { orderId }, query);
  }
}
