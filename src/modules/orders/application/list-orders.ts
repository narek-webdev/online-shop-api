import type { HistoryQuery } from '../../../shared/application/purchases.js';
import type { OrderReader } from './order-store.js';

export class ListOrders {
  constructor(private readonly store: Pick<OrderReader, 'orders'>) {}

  execute(userId: string, query: HistoryQuery) {
    return this.store.orders(userId, query);
  }
}
