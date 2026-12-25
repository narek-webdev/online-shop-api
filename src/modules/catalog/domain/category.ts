export type CategoryDetails = {
  name: string;
  slug: string;
  description: string;
};

export type Category = CategoryDetails & {
  id: string;
  shopId: string;
  createdAt: Date;
  updatedAt: Date;
};

export class CatalogUnavailable extends Error {}
export class CatalogForbidden extends Error {}
export class ArchivedCatalog extends Error {}
export class CategorySlugConflict extends Error {}
export class CategoryInUse extends Error {}
export class StaleCategory extends Error {}
export class ShopMismatch extends Error {}

export type Catalog = { ownerId: string; status: string };

export function requireAccess(shop: Catalog, ownerId?: string) {
  if (ownerId && shop.ownerId === ownerId) return;
  if (shop.status !== 'active') throw new CatalogUnavailable();
  if (ownerId) throw new CatalogForbidden();
}

export function requireWritable(shop: Catalog, ownerId: string) {
  requireAccess(shop, ownerId);
  if (shop.status === 'archived') throw new ArchivedCatalog();
}
