import { sufficient } from '../domain/payment.js';
import type { PaymentResult, PaymentSimulator, PaymentStore } from './payment-store.js';

export class PayOrder {
  constructor(private readonly store: PaymentStore, private readonly simulator: PaymentSimulator) {}

  execute(userId: string, orderId: string, key: string) {
    return this.store.payOnce(userId, orderId, key, async (order): Promise<PaymentResult> => {
      if (order.paid) return { conflict: 'already-paid' };
      if (!sufficient(await order.lockStock())) return { conflict: 'insufficient-stock' };
      const outcome = this.simulator.simulate(order.amount);
      return { payment: await order.record(outcome) };
    });
  }
}
