import type { Page, PageQuery } from '../../../shared/application/pagination.js';
import type { Cart, CartItem, Line, Offer } from '../domain/cart.js';

export type CartQuery = PageQuery & { sort: 'created_at' | '-created_at' };
export interface CartReader {
  get(userId: string): Promise<Cart>;
  list(userId: string, query: CartQuery): Promise<Page<CartItem>>;
  find(userId: string, id: string): Promise<CartItem>;
}

export type Addition = { variantId: string; qty: number };
export type AddResult = { item: CartItem } | { conflict: 'duplicate' | 'unavailable' | 'overflow' };
export type AdditionContext = {
  duplicate(): Promise<boolean>;
  offer(): Promise<Offer | null>;
  currentTotal(): Promise<bigint>;
  insert(): Promise<Line>;
};
export interface CartAdder {
  addOnce(userId: string, key: string, input: Addition, work: (cart: AdditionContext) => Promise<AddResult>): Promise<AddResult>;
}

export type ItemVersion = (current: CartItem) => boolean;
export type LockedItem = {
  current: CartItem;
  offer: Offer;
  otherTotal(): Promise<bigint>;
  save(qty: number): Promise<Line>;
  remove(): Promise<void>;
};
export interface CartTransactions {
  withItem<T>(userId: string, id: string, work: (row: LockedItem) => Promise<T>): Promise<T>;
}
