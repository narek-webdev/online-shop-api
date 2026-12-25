import type { PaymentSimulator } from '../application/payment-store.js';
import type { Outcome } from '../domain/payment.js';

export class LocalPaymentSimulator implements PaymentSimulator {
  constructor(private readonly outcome: Outcome) {}

  simulate(): Outcome {
    return this.outcome;
  }
}
