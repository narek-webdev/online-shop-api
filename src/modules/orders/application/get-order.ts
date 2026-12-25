import type { OrderReader } from './order-store.js';

export class GetOrder {
  constructor(private readonly store: Pick<OrderReader, 'order'>) {}

  execute(userId: string, id: string) {
    return this.store.order(userId, id);
  }
}
