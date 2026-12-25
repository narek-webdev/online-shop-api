import {
  requireWritable, type Category, type CategoryDetails,
} from '../domain/category.js';

type LockedCatalog = {
  ownerId: string;
  status: string;
  create(details: CategoryDetails): Promise<Category>;
};

export type CategoryOperation = (shop: LockedCatalog) => Promise<Category>;

export interface CategoryWriter {
  withShop(shopId: string, userId: string, operation: CategoryOperation): Promise<Category>;
}

export class CreateCategory {
  constructor(private readonly categories: CategoryWriter) {}

  execute(shopId: string, userId: string, details: CategoryDetails) {
    return this.categories.withShop(shopId, userId, shop => {
      requireWritable(shop, userId);
      return shop.create(details);
    });
  }
}
