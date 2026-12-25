import { OutstandingOrders, ShopNotFound, StaleVersion, type Shop } from '../domain/shop.js';
import type { ShopTransactions, VersionCheck } from './shop-store.js';

export class ArchiveShop {
  constructor(private readonly shops: ShopTransactions) {}

  execute(id: string, ownerId: string, matches: VersionCheck<Shop>) {
    return this.shops.withOwnerLock(id, ownerId, async record => {
      if (record.shop.status === 'archived') throw new ShopNotFound();
      if (!matches(record.shop)) throw new StaleVersion();
      if (await record.hasOutstandingOrders()) throw new OutstandingOrders();
      await record.save({ status: 'archived' });
    });
  }
}
