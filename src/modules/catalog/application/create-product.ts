import { requireWritable } from '../domain/category.js';
import type { NewProduct } from '../domain/product.js';
import type { ProductWriter } from './product-store.js';

export class CreateProduct {
  constructor(private readonly products: ProductWriter) {}

  execute(shopId: string, userId: string, input: NewProduct) {
    return this.products.withShop(shopId, userId, row => {
      requireWritable(row.shop, userId);
      return row.createWithVariant(input);
    });
  }
}
