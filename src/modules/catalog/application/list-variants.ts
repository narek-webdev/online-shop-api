import type { VariantQuery, VariantReader } from './variant-store.js';

export class ListVariants {
  constructor(private readonly variants: Pick<VariantReader, 'list'>) {}

  execute(productId: string, query: VariantQuery) {
    return this.variants.list(productId, query);
  }
}
