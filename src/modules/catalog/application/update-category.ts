import { requireWritable, StaleCategory, type CategoryDetails } from '../domain/category.js';
import type { CategoryTransactions, VersionCheck } from './category-store.js';

export class UpdateCategory {
  constructor(private readonly categories: CategoryTransactions) {}

  execute(id: string, userId: string, matches: VersionCheck, changes: Partial<CategoryDetails>) {
    return this.categories.withCategory(id, userId, row => {
      requireWritable(row.shop, userId);
      if (!matches(row.category)) throw new StaleCategory();
      return row.save(changes);
    });
  }
}
