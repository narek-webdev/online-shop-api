import type { Page } from '../../../shared/application/pagination.js';
import type { Catalog } from '../domain/category.js';
import type { CatalogProduct, NewProduct, ProductChanges } from '../domain/product.js';
import type { ProductQuery } from './category-store.js';

export interface ProductReader {
  find(id: string, ownerId?: string): Promise<CatalogProduct>;
  list(query: ProductQuery, shopId?: string): Promise<Page<CatalogProduct> & { writable: boolean }>;
}

export type ProductCreation = {
  shop: Catalog;
  createWithVariant(input: NewProduct): Promise<CatalogProduct>;
};
export interface ProductWriter {
  withShop(shopId: string, userId: string, work: (row: ProductCreation) => Promise<CatalogProduct>): Promise<CatalogProduct>;
}

export type ProductVersion = (current: CatalogProduct) => boolean;
export type LockedProduct = {
  shop: Catalog;
  current: CatalogProduct;
  save(changes: ProductChanges): Promise<CatalogProduct>;
  archive(): Promise<void>;
};
export interface ProductTransactions {
  withProduct<T>(id: string, userId: string, work: (row: LockedProduct) => Promise<T>): Promise<T>;
}
