import { CategoryInUse, requireWritable, StaleCategory } from '../domain/category.js';
import type { CategoryTransactions, VersionCheck } from './category-store.js';

export class DeleteCategory {
  constructor(private readonly categories: CategoryTransactions) {}

  execute(id: string, userId: string, matches: VersionCheck) {
    return this.categories.withCategory(id, userId, async row => {
      requireWritable(row.shop, userId);
      if (!matches(row.category)) throw new StaleCategory();
      if (await row.assigned()) throw new CategoryInUse();
      await row.remove();
    });
  }
}
