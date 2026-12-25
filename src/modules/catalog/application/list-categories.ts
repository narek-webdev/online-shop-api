import type { CategoryReader, CategorySource, CategoryQuery } from './category-store.js';

export class ListCategories {
  constructor(private readonly categories: Pick<CategoryReader, 'list'>) {}

  execute(source: CategorySource, query: CategoryQuery) {
    return this.categories.list(source, query);
  }
}
