import { CatalogUnavailable, requireAccess, type Catalog } from './category.js';

export type CatalogProduct = {
  id: string;
  shopId: string;
  createdAt: Date;
  updatedAt: Date;
  title: string;
  description: string;
  slug: string;
  images: string[];
  status: 'draft' | 'active' | 'archived';
  shopArchived: boolean;
  minPrice: number | null;
  isAvailable: boolean;
};

type ProductDetails = Pick<CatalogProduct, 'title' | 'slug' | 'images' | 'description'>;
export type NewProduct = ProductDetails & {
  initialVariant: { sku: string; attributes: Record<string, string>; price: number; qty: number };
};
export type ProductChanges = Partial<ProductDetails> & { status?: 'draft' | 'active' };
export class ProductConflict extends Error {}
export class ArchivedProduct extends Error {}
export class MissingVariant extends Error {}
export class StaleProduct extends Error {}

export function requireProductAccess(shop: Catalog, status: string, ownerId?: string) {
  if (status !== 'active' && shop.ownerId !== ownerId) throw new CatalogUnavailable();
  requireAccess(shop, ownerId);
}

export function requireEditable(product: CatalogProduct, changes: ProductChanges) {
  if (product.status === 'archived') throw new ArchivedProduct();
  if (changes.status === 'active' && product.minPrice === null) throw new MissingVariant();
}
