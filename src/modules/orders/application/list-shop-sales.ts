import type { HistoryQuery } from '../../../shared/application/purchases.js';
import type { OrderReader } from './order-store.js';

export class ListShopSales {
  constructor(private readonly store: Pick<OrderReader, 'shops'>) {}

  execute(userId: string, shopId: string, query: HistoryQuery) {
    return this.store.shops(userId, { shopId }, query);
  }
}
