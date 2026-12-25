import type { Design, DesignFields } from '../domain/shop.js';
import type { VersionCheck } from './shop-store.js';
import type { UpdateDesign } from './update-design.js';

export class ReplaceDesign {
  constructor(private readonly update: UpdateDesign) {}

  execute(id: string, ownerId: string, matches: VersionCheck<Design>, fields: DesignFields) {
    return this.update.execute(id, ownerId, matches, fields);
  }
}
