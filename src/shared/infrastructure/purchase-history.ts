import type { HistoryQuery } from '../application/purchases.js';
import type { SignedCursor } from './signed-cursor.js';

export class PurchaseHistory {
  constructor(private readonly cursors: SignedCursor) {}

  page(userId: string, scope: string, query: HistoryQuery) {
    const { limit, sort, status, createdFrom, createdTo } = query;
    const page = this.cursors.bind(query, id => [scope, userId, id, limit, sort, status, createdFrom, createdTo]);
    const direction = sort === 'created_at' ? 'asc' as const : 'desc' as const;
    return {
      createdAt: { gte: createdFrom, lt: createdTo },
      options: {
        orderBy: [{ createdAt: direction }, { id: direction }],
        ...(page.anchor && { cursor: { id: page.anchor } }), take: page.take,
      },
      finish: page.finish,
    };
  }
}
