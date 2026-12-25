import type { PaymentReader } from './payment-store.js';

export class GetPayment {
  constructor(private readonly store: Pick<PaymentReader, 'find'>) {}

  execute(userId: string, id: string) {
    return this.store.find(userId, id);
  }
}
