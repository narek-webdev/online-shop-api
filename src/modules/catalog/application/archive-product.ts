import { requireWritable } from '../domain/category.js';
import { StaleProduct } from '../domain/product.js';
import type { ProductTransactions, ProductVersion } from './product-store.js';

export class ArchiveProduct {
  constructor(private readonly products: ProductTransactions) {}

  execute(id: string, userId: string, matches: ProductVersion) {
    return this.products.withProduct(id, userId, async row => {
      requireWritable(row.shop, userId);
      if (!matches(row.current)) throw new StaleProduct();
      if (row.current.status !== 'archived') await row.archive();
    });
  }
}
