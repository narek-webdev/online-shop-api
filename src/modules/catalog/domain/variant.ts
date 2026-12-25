import { requireWritable, type Catalog } from './category.js';
import { ArchivedProduct, requireProductAccess } from './product.js';

export type VariantDetails = {
  sku: string;
  attributes: Record<string, string>;
  price: number;
  qty: number;
};
export type VariantParent = { id: string; shopId: string; status: string; shop: Catalog };
export type Variant = VariantDetails & {
  id: string;
  productId: string;
  createdAt: Date;
  updatedAt: Date;
  archived: boolean;
  published: boolean;
  writable: boolean;
};

export class VariantConflict extends Error {}
export class StaleVariant extends Error {}
export class LastVariant extends Error {}
export class ArchivedVariant extends Error {}
export class TooManyAttributes extends Error {}

export function published(parent: VariantParent) {
  return parent.status === 'active' && parent.shop.status === 'active';
}

export function editable(parent: VariantParent) {
  return parent.status !== 'archived' && parent.shop.status !== 'archived';
}

export function requireVariantWrite(parent: VariantParent, userId: string) {
  requireProductAccess(parent.shop, parent.status, userId);
  requireWritable(parent.shop, userId);
  if (parent.status === 'archived') throw new ArchivedProduct();
}

export function mergeVariant(current: Variant, changes: Partial<VariantDetails>) {
  if (current.archived) throw new ArchivedVariant();
  if (!changes.attributes) return changes;
  const attributes = { ...current.attributes, ...changes.attributes };
  if (Object.keys(attributes).length > 20) throw new TooManyAttributes();
  return { ...changes, attributes };
}
