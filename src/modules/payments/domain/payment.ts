import type { PurchaseRecord } from '../../../shared/application/purchases.js';

export const outcomes = ['succeeded', 'failed'] as const;
export type Outcome = typeof outcomes[number];
export type Payment = PurchaseRecord & { orderId: string; amount: number; status: Outcome };
export type Stock = { required: number; available: number; published: boolean };

export function sufficient(stock: Stock[]) {
  return stock.length > 0 && stock.every(v => v.published && v.required > 0 && v.available >= v.required);
}
