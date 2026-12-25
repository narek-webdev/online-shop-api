import type { VariantReader } from './variant-store.js';

export class GetVariant {
  constructor(private readonly variants: Pick<VariantReader, 'find'>) {}

  execute(id: string, ownerId?: string) {
    return this.variants.find(id, ownerId);
  }
}
