import { requireWritable } from '../domain/category.js';
import { requireEditable, StaleProduct, type ProductChanges } from '../domain/product.js';
import type { ProductTransactions, ProductVersion } from './product-store.js';

export class UpdateProduct {
  constructor(private readonly products: ProductTransactions) {}

  execute(id: string, userId: string, matches: ProductVersion, changes: ProductChanges) {
    return this.products.withProduct(id, userId, row => {
      requireWritable(row.shop, userId);
      if (!matches(row.current)) throw new StaleProduct();
      requireEditable(row.current, changes);
      return row.save(changes);
    });
  }
}
