import type { HistoryQuery } from '../../../shared/application/purchases.js';
import type { PaymentReader } from './payment-store.js';

export class ListPayments {
  constructor(private readonly store: Pick<PaymentReader, 'list'>) {}

  execute(userId: string, orderId: string, query: HistoryQuery) {
    return this.store.list(userId, orderId, query);
  }
}
