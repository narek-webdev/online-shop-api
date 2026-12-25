import { mergeVariant, requireVariantWrite, StaleVariant, type VariantDetails } from '../domain/variant.js';
import type { VariantTransactions, VariantVersion } from './variant-store.js';

export class UpdateVariant {
  constructor(private readonly variants: VariantTransactions) {}

  execute(id: string, userId: string, matches: VariantVersion, changes: Partial<VariantDetails>) {
    return this.variants.withVariant(id, userId, row => {
      requireVariantWrite(row.parent, userId);
      if (!matches(row.current)) throw new StaleVariant();
      return row.save(mergeVariant(row.current, changes));
    });
  }
}
