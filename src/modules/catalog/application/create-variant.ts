import { requireVariantWrite, type VariantDetails } from '../domain/variant.js';
import type { VariantWriter } from './variant-store.js';

export class CreateVariant {
  constructor(private readonly variants: VariantWriter) {}

  execute(productId: string, userId: string, details: VariantDetails) {
    return this.variants.withParent(productId, userId, row => {
      requireVariantWrite(row.parent, userId);
      return row.create(details);
    });
  }
}
