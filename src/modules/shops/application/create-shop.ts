import type { ShopDetails } from '../domain/shop.js';
import type { ShopCreator } from './shop-store.js';

export class CreateShop {
  constructor(private readonly shops: ShopCreator) {}

  execute(ownerId: string, details: ShopDetails) {
    return this.shops.createWithDesign(ownerId, details);
  }
}
