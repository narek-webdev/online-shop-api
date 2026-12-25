import type { Page, PageQuery } from '../../../shared/application/pagination.js';
import type { CatalogProduct } from '../domain/product.js';
import type { Catalog, Category, CategoryDetails } from '../domain/category.js';

export type CategorySource = { shopId: string } | { productId: string };
export type CatalogQuery = PageQuery & {
  ownerId?: string;
  viewerId?: string;
  q?: string;
};
export type CategoryQuery = CatalogQuery & { sort: 'created_at' | '-created_at' | 'name' | '-name' };
export type ProductQuery = CatalogQuery & {
  sort: 'created_at' | '-created_at' | 'title' | '-title' | 'min_price' | '-min_price';
  shopId?: string;
  status?: CatalogProduct['status'];
  categoryIds?: string[];
  minPrice?: number;
  maxPrice?: number;
  isAvailable?: boolean;
};
type CategoryView = { category: Category; writable: boolean };
export interface CategoryReader {
  find(id: string, ownerId?: string): Promise<CategoryView>;
  list(source: CategorySource, query: CategoryQuery): Promise<Page<Category> & { writable: boolean }>;
  products(id: string, query: ProductQuery): Promise<Page<CatalogProduct>>;
}

export type VersionCheck = (category: Category) => boolean;
export type LockedCategory = {
  shop: Catalog;
  category: Category;
  save(changes: Partial<CategoryDetails>): Promise<Category>;
  assigned(): Promise<boolean>;
  remove(): Promise<void>;
};
export interface CategoryTransactions {
  withCategory<T>(id: string, userId: string, work: (row: LockedCategory) => Promise<T>): Promise<T>;
}

export type Membership = {
  shop: Catalog;
  shopId: string;
  categoryShopId: string;
  attach(): Promise<void>;
  detach(): Promise<void>;
};
export interface MembershipTransactions {
  withMembership(productId: string, categoryId: string, userId: string, work: (row: Membership) => Promise<void>): Promise<void>;
}
