import { ShopNotFound } from '../domain/shop.js';
import type { ShopReader } from './shop-store.js';

export class GetShop {
  constructor(private readonly shops: ShopReader) {}

  async execute(id: string, ownerId?: string) {
    const shop = await this.shops.find(id, ownerId);
    if (!shop) throw new ShopNotFound();
    return shop;
  }
}
