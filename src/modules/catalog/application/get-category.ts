import type { CategoryReader } from './category-store.js';

export class GetCategory {
  constructor(private readonly categories: Pick<CategoryReader, 'find'>) {}

  execute(id: string, ownerId?: string) {
    return this.categories.find(id, ownerId);
  }
}
