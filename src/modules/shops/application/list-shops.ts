import type { ShopDirectory, ShopQuery } from './shop-store.js';

export class ListShops {
  constructor(private readonly directory: ShopDirectory) {}

  execute(query: ShopQuery) {
    return this.directory.list(query);
  }
}
