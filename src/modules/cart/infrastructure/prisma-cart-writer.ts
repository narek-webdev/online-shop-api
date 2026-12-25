import type { PrismaClient } from '@prisma/client';
import type {
  Addition, AdditionContext, AddResult, CartAdder, CartTransactions, LockedItem,
} from '../application/cart-store.js';
import { AdditionPending, CartNotFound, KeyConflict, priceLine } from '../domain/cart.js';
import { lockCart, lockOffer, total, touch } from './cart-lines.js';

function snapshot(result: AddResult) {
  return JSON.stringify(result, (_key, value) => typeof value === 'bigint' ? value.toString() : value);
}

function restore(value: string): AddResult {
  return JSON.parse(value, (key, field) => {
    if (key === 'createdAt' || key === 'updatedAt') return new Date(field);
    if (key === 'unitPrice' || key === 'amount') return BigInt(field);
    return field;
  });
}

export class PrismaCartWriter implements CartAdder, CartTransactions {
  constructor(private readonly prisma: PrismaClient) {}

  addOnce(userId: string, requestKey: string, input: Addition, work: (cart: AdditionContext) => Promise<AddResult>) {
    return this.prisma.$transaction(async tx => {
      // A concurrent retry must fail fast, before waiting on the cart row.
      const scope = JSON.stringify(['cart-add', userId, requestKey]);
      const [lock] = await tx.$queryRaw<{ acquired: boolean }[]>`
        SELECT pg_try_advisory_xact_lock(hashtextextended(${scope}::text, 0)) AS acquired
      `;
      if (!lock?.acquired) throw new AdditionPending();
      const cartId = await lockCart(tx, userId);
      const { variantId, qty } = input;
      await tx.$executeRaw`DELETE FROM cart_additions WHERE cart_id = ${cartId}::uuid AND expires_at <= clock_timestamp()`;
      const prior = await tx.cartAddition.findUnique({ where: { cartId_requestKey: { cartId, requestKey } } });
      if (prior) {
        if (prior.variantId !== variantId || prior.qty !== qty) throw new KeyConflict();
        return restore(prior.result);
      }
      const result = await work({
        duplicate: async () => !!await tx.cartItem.findUnique({
          where: { cartId_variantId: { cartId, variantId } }, select: { id: true },
        }),
        offer: () => lockOffer(tx, variantId),
        currentTotal: () => total(tx, cartId),
        insert: () => tx.cartItem.create({ data: { cartId, variantId, qty } }),
      });
      if ('item' in result) await touch(tx, cartId);
      await tx.cartAddition.create({ data: { cartId, requestKey, variantId, qty, result: snapshot(result) } });
      return result;
    });
  }

  withItem<T>(userId: string, id: string, work: (row: LockedItem) => Promise<T>) {
    return this.prisma.$transaction(async tx => {
      const cartId = await lockCart(tx, userId);
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM cart_items WHERE id = ${id}::uuid AND cart_id = ${cartId}::uuid FOR UPDATE
      `;
      if (!locked) throw new CartNotFound();
      const where = { id, cartId };
      const item = await tx.cartItem.findUniqueOrThrow({ where });
      const offer = await lockOffer(tx, item.variantId);
      if (!offer) throw new CartNotFound();
      const result = await work({
        current: priceLine(item, offer), offer,
        otherTotal: () => total(tx, cartId, id),
        save: qty => tx.cartItem.update({ where, data: { qty } }),
        remove: async () => { await tx.cartItem.delete({ where }); },
      });
      await touch(tx, cartId);
      return result;
    });
  }
}
