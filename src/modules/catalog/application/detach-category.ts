import { requireWritable, ShopMismatch } from '../domain/category.js';
import type { MembershipTransactions } from './category-store.js';

export class DetachCategory {
  constructor(private readonly memberships: MembershipTransactions) {}

  execute(productId: string, categoryId: string, userId: string) {
    return this.memberships.withMembership(productId, categoryId, userId, row => {
      requireWritable(row.shop, userId);
      if (row.shopId !== row.categoryShopId) throw new ShopMismatch();
      return row.detach();
    });
  }
}
