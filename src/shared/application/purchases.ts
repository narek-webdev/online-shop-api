import type { PageQuery } from './pagination.js';

export class PurchaseNotFound extends Error {}
export class PurchasePending extends Error {}
export class PurchaseKeyConflict extends Error {}
export class AmountOverflow extends Error {}

export function cents(amount: bigint) {
  if (amount < 0n || amount > BigInt(Number.MAX_SAFE_INTEGER)) throw new AmountOverflow();
  return Number(amount);
}

export type HistoryQuery = PageQuery & {
  sort: 'created_at' | '-created_at';
  createdFrom?: string;
  createdTo?: string;
  status?: string;
};
export type PurchaseRecord = { id: string; createdAt: Date; updatedAt: Date };
