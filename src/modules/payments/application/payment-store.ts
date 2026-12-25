import type { Page } from '../../../shared/application/pagination.js';
import type { HistoryQuery } from '../../../shared/application/purchases.js';
import type { Outcome, Payment, Stock } from '../domain/payment.js';

export interface PaymentReader {
  list(userId: string, orderId: string, query: HistoryQuery): Promise<Page<Payment>>;
  find(userId: string, id: string): Promise<Payment>;
}
export type PaymentResult = { payment: Payment } | { conflict: 'already-paid' | 'insufficient-stock' };
export type LockedOrder = {
  paid: boolean;
  amount: number;
  lockStock(): Promise<Stock[]>;
  record(status: Outcome): Promise<Payment>;
};
export interface PaymentStore {
  payOnce(userId: string, orderId: string, key: string, work: (order: LockedOrder) => Promise<PaymentResult>): Promise<PaymentResult>;
}
export interface PaymentSimulator {
  simulate(amount: number): Outcome;
}
