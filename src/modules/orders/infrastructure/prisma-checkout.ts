import type { PrismaClient } from '@prisma/client';
import { cents, PurchaseNotFound } from '../../../shared/application/purchases.js';
import { lockOffers } from '../../../shared/infrastructure/lock-offers.js';
import { purchaseOnce } from '../../../shared/infrastructure/purchase-replay.js';
import type { CheckoutCart, CheckoutResult, CheckoutStore, Selection } from '../application/checkout.js';

export class PrismaCheckout implements CheckoutStore {
  constructor(private readonly prisma: PrismaClient) {}

  checkout(userId: string, key: string, input: Selection, work: (cart: CheckoutCart) => Promise<CheckoutResult>) {
    const request = {
      userId, target: 'POST /orders', requestKey: key, hours: 24 as const,
      payload: JSON.stringify([input.cartVersion, input.itemIds]),
    };
    return this.prisma.$transaction(tx => purchaseOnce(tx, request, async () => {
      const [cart] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM carts WHERE user_id = ${userId}::uuid FOR UPDATE
      `;
      if (!cart) throw new PurchaseNotFound();
      const cartId = cart.id;
      const targets = await tx.$queryRaw<{ id: string }[]>`
        SELECT variant_id AS id FROM cart_items WHERE cart_id = ${cartId}::uuid ORDER BY id FOR UPDATE
      `;
      await lockOffers(tx, targets.map(row => row.id), false);
      const rows = await tx.cartItem.findMany({
        where: { cartId },
        include: { productVariant: { include: { product: { select: {
          title: true, status: true, shop: { select: { status: true } },
        } } } } },
      });
      const lines = rows.map(({ id, qty, productVariant: v }) => ({
        id, qty, variantId: v.id, productId: v.productId, shopId: v.shopId, unitPrice: v.price,
        productTitle: v.product.title, variantAttributes: v.attributes as Record<string, string>,
        isAvailable: !v.archivedAt && v.product.status === 'active' && v.product.shop.status === 'active' && v.qty >= qty,
      }));
      return work({
        id: cartId, lines,
        async place(groups, total) {
          const order = await tx.order.create({ data: { userId, totalAmount: total } });
          const shops = await tx.shopOrder.createManyAndReturn({
            data: groups.map(({ shopId, subtotal }) => ({ orderId: order.id, shopId, subtotal })),
            select: { id: true, shopId: true },
          });
          const shopOrders = new Map(shops.map(row => [row.shopId, row.id]));
          const items = groups.flatMap(group => group.lines.map(line => ({
            shopOrderId: shopOrders.get(group.shopId)!, shopId: group.shopId, productId: line.productId,
            variantId: line.variantId, productTitle: line.productTitle, variantAttributes: line.variantAttributes,
            unitPrice: line.unitPrice, qty: line.qty,
          })));
          await tx.orderItem.createMany({ data: items });
          const removed = await tx.cartItem.deleteMany({ where: { cartId, id: { in: input.itemIds } } });
          if (removed.count !== items.length) throw new Error('Cart changed during checkout');
          await tx.cart.update({ where: { id: cartId }, data: { updatedAt: new Date() } });
          return { ...order, totalAmount: cents(order.totalAmount), status: 'pending' };
        },
      });
    }), { timeout: 15000 });
  }
}
