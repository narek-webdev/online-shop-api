import { requireWritable, StaleVersion, type Shop, type ShopChanges } from '../domain/shop.js';
import type { ShopTransactions, VersionCheck } from './shop-store.js';

export class UpdateShop {
  constructor(private readonly shops: ShopTransactions) {}

  execute(id: string, ownerId: string, matches: VersionCheck<Shop>, changes: ShopChanges) {
    return this.shops.withOwnerLock(id, ownerId, record => {
      requireWritable(record.shop);
      if (!matches(record.shop)) throw new StaleVersion();
      return record.save(changes);
    });
  }
}
