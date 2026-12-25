import { createHmac, timingSafeEqual } from 'node:crypto';
import { InvalidCursor, type Page, type PageQuery } from '../application/pagination.js';

export class SignedCursor {
  constructor(private readonly key: Buffer) {}

  forCollection<T extends PageQuery>(scope: string, query: T) {
    const { cursor, ...filters } = query;
    return this.bind({ cursor, limit: query.limit }, id => [scope, filters, id]);
  }

  // Each collection supplies its existing signature inputs so issued cursors stay valid.
  bind({ cursor, limit }: PageQuery, payload: (id: string) => unknown[]) {
    const encode = (id: string) => id + '.' + createHmac('sha256', this.key)
      .update(JSON.stringify(payload(id))).digest('base64url');
    const anchor = cursor?.slice(0, 36);
    if (cursor && anchor) {
      const actual = Buffer.from(cursor);
      const expected = Buffer.from(encode(anchor));
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new InvalidCursor();
    }
    return {
      anchor,
      take: limit + (anchor ? 2 : 1),
      finish<T extends { id: string }>(rows: T[]): Page<T> {
        // An inclusive anchor must still be present in the filtered result.
        if (anchor && rows[0]?.id !== anchor) throw new InvalidCursor();
        const start = anchor ? 1 : 0;
        const items = rows.slice(start, start + limit);
        const last = items.at(-1);
        return { items, next: last && rows.length > start + limit ? encode(last.id) : null };
      },
    };
  }
}
