import type { PurchaseRecord } from '../../../shared/application/purchases.js';

export const steps = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'] as const;
export type Step = typeof steps[number];
export const orderStates = ['pending', 'confirmed', 'processing', 'partially_completed', 'completed'] as const;
export type Order = PurchaseRecord & {
  userId: string; totalAmount: number; paymentStatus: string; status: typeof orderStates[number];
};
export type ShopOrder = PurchaseRecord & {
  orderId: string; shopId: string; status: Step; subtotal: number;
  buyer: boolean; merchant: boolean; paid: boolean;
};
export type OrderItem = PurchaseRecord & {
  shopOrderId: string; productId: string; variantId: string; productTitle: string;
  variantAttributes: Record<string, string>; qty: number; unitPrice: number; totalAmount: number;
};

export class StaleShopOrder extends Error {}
export class InvalidFulfillment extends Error {
  constructor(readonly paid: boolean, readonly expected: Step | undefined) { super(); }
}

export function aggregate(states: string[]): Order['status'] {
  if (!states.length) throw new Error('Order without shops');
  if (states.every(s => s === 'delivered')) return 'completed';
  if (states.includes('delivered')) return 'partially_completed';
  if (states.every(s => s === 'pending')) return 'pending';
  if (states.every(s => s === 'confirmed')) return 'confirmed';
  return 'processing';
}

export function nextStep(row: ShopOrder) {
  if (!row.merchant || !row.paid) return undefined;
  return steps[steps.indexOf(row.status) + 1];
}
