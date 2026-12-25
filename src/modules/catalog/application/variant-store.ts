import type { Page } from '../../../shared/application/pagination.js';
import type { CatalogQuery } from './category-store.js';
import type { Variant, VariantDetails, VariantParent } from '../domain/variant.js';

export type VariantQuery = Omit<CatalogQuery, 'q'> & {
  sort: 'created_at' | '-created_at';
  isAvailable?: boolean;
};
export interface VariantReader {
  find(id: string, ownerId?: string): Promise<Variant>;
  list(productId: string, query: VariantQuery): Promise<Page<Variant> & { writable: boolean }>;
}

export type VariantCreation = {
  parent: VariantParent;
  create(details: VariantDetails): Promise<Variant>;
};
export interface VariantWriter {
  withParent(productId: string, userId: string, work: (row: VariantCreation) => Promise<Variant>): Promise<Variant>;
}

export type VariantVersion = (current: Variant) => boolean;
export type LockedVariant = {
  parent: VariantParent;
  current: Variant;
  save(changes: Partial<VariantDetails>): Promise<Variant>;
  hasSibling(): Promise<boolean>;
  archive(): Promise<void>;
};
export interface VariantTransactions {
  withVariant<T>(id: string, userId: string, work: (row: LockedVariant) => Promise<T>): Promise<T>;
}
