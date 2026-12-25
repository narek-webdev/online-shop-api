import type { CartVersion } from '../application/cart-version.js';
import type { SignedCursor } from '../../../shared/infrastructure/signed-cursor.js';
import { Prisma, type PrismaClient } from '@prisma/client';
import type { CartQuery, CartReader } from '../application/cart-store.js';
import { CartNotFound, totals } from '../domain/cart.js';
import { line, variantFields } from './cart-lines.js';

const snapshot = { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead };
const include = { productVariant: { select: variantFields } };

export class PrismaCartReader implements CartReader {
  constructor(private readonly prisma: PrismaClient, private readonly cursors: SignedCursor, private readonly version: CartVersion) {}

  get(userId: string) {
    return this.prisma.$transaction(async tx => {
      const cart = await tx.cart.findUnique({
        where: { userId, user: { deletedAt: null } },
        include: { cartItems: { include } },
      });
      if (!cart) throw new CartNotFound();
      const { cartItems, ...details } = cart;
      const items = cartItems.map(line);
      return { ...details, ...totals(items), version: this.version.calculate(cart.id, items) };
    }, snapshot);
  }

  find(userId: string, id: string) {
    return this.prisma.$transaction(async tx => {
      const row = await tx.cartItem.findFirst({ where: { id, cart: { userId, user: { deletedAt: null } } }, include });
      if (!row) throw new CartNotFound();
      return line(row);
    }, snapshot);
  }

  list(userId: string, query: CartQuery) {
    return this.prisma.$transaction(async tx => {
      const cart = await tx.cart.findUnique({ where: { userId, user: { deletedAt: null } }, select: { id: true } });
      if (!cart) throw new CartNotFound();
      const { sort, limit } = query;
      const page = this.cursors.bind(query, id => ['cart', userId, cart.id, sort, limit, id]);
      const direction = sort === 'created_at' ? 'asc' : 'desc';
      const rows = await tx.cartItem.findMany({
        where: { cartId: cart.id }, include, orderBy: [{ createdAt: direction }, { id: direction }],
        ...(page.anchor && { cursor: { id: page.anchor } }), take: page.take,
      });
      const result = page.finish(rows);
      return { items: result.items.map(line), next: result.next };
    }, snapshot);
  }
}
