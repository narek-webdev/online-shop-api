import { LastVariant, requireVariantWrite, StaleVariant } from '../domain/variant.js';
import type { VariantTransactions, VariantVersion } from './variant-store.js';

export class ArchiveVariant {
  constructor(private readonly variants: VariantTransactions) {}

  execute(id: string, userId: string, matches: VariantVersion) {
    return this.variants.withVariant(id, userId, async row => {
      requireVariantWrite(row.parent, userId);
      if (!matches(row.current)) throw new StaleVariant();
      if (row.current.archived) return;
      if (row.parent.status === 'active' && !await row.hasSibling()) throw new LastVariant();
      await row.archive();
    });
  }
}
