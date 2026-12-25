import type { ProductQuery } from './category-store.js';
import type { ProductReader } from './product-store.js';

export class ListProducts {
  constructor(private readonly products: Pick<ProductReader, 'list'>) {}

  execute(query: ProductQuery, shopId?: string) {
    return this.products.list(query, shopId);
  }
}
