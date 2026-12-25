import type { ProductReader } from './product-store.js';

export class GetProduct {
  constructor(private readonly products: Pick<ProductReader, 'find'>) {}

  execute(id: string, ownerId?: string) {
    return this.products.find(id, ownerId);
  }
}
