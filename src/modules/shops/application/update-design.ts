import { ShopNotFound, StaleVersion, type Design, type DesignFields } from '../domain/shop.js';
import type { ShopTransactions, VersionCheck } from './shop-store.js';

export class UpdateDesign {
  constructor(private readonly shops: ShopTransactions) {}

  execute(id: string, ownerId: string, matches: VersionCheck<Design>, fields: Partial<DesignFields>) {
    return this.shops.withOwnerLock(id, ownerId, async record => {
      if (record.shop.status === 'archived') throw new ShopNotFound();
      if (!matches(await record.design())) throw new StaleVersion();
      return record.saveDesign(fields);
    });
  }
}
