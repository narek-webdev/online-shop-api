import { ShopNotFound } from '../domain/shop.js';
import type { DesignReader } from './shop-store.js';

export class GetDesign {
  constructor(private readonly designs: DesignReader) {}

  async execute(id: string, ownerId?: string) {
    const design = await this.designs.findDesign(id, ownerId);
    if (!design) throw new ShopNotFound();
    return design;
  }
}
