import type { Page, PageQuery } from '../../../shared/application/pagination.js';
import type { Design, DesignFields, Shop, ShopChanges, ShopDetails, ShopStatus } from '../domain/shop.js';

export interface ShopCreator {
  createWithDesign(ownerId: string, details: ShopDetails): Promise<Shop>;
}

export interface ShopReader {
  // Omitting ownerId selects only public, active shops.
  find(id: string, ownerId?: string): Promise<Shop | null>;
}

export interface DesignReader {
  findDesign(id: string, ownerId?: string): Promise<Design | null>;
}

export type ShopQuery = PageQuery & {
  sort: 'created_at' | '-created_at' | 'title' | '-title';
} & ({ ownerId: string; status?: ShopStatus; q?: never } | { ownerId?: never; status?: never; q?: string });

export interface ShopDirectory {
  list(query: ShopQuery): Promise<Page<Shop>>;
}

export interface LockedShop {
  shop: Shop;
  design(): Promise<Design>;
  hasOutstandingOrders(): Promise<boolean>;
  save(changes: ShopChanges | { status: 'archived' }): Promise<Shop>;
  saveDesign(changes: Partial<DesignFields>): Promise<Design>;
}

export interface ShopTransactions {
  withOwnerLock<T>(id: string, ownerId: string, work: (record: LockedShop) => Promise<T>): Promise<T>;
}

export type VersionCheck<T> = (current: T) => boolean;
