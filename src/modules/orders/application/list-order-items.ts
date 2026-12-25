import type { HistoryQuery } from '../../../shared/application/purchases.js';
import type { OrderReader } from './order-store.js';

export class ListOrderItems {
  constructor(private readonly store: Pick<OrderReader, 'items'>) {}

  execute(userId: string, id: string, query: HistoryQuery) {
    return this.store.items(userId, id, query);
  }
}
