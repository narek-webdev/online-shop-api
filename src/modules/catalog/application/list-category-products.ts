import type { CategoryReader, ProductQuery } from './category-store.js';

export class ListCategoryProducts {
  constructor(private readonly categories: Pick<CategoryReader, 'products'>) {}

  execute(id: string, query: ProductQuery) {
    return this.categories.products(id, query);
  }
}
