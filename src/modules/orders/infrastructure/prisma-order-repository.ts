import { Prisma, type PrismaClient } from '@prisma/client';
import { cents, PurchaseNotFound, type HistoryQuery } from '../../../shared/application/purchases.js';
import type { PurchaseHistory } from '../../../shared/infrastructure/purchase-history.js';
import { lockBuyer } from '../../../shared/infrastructure/purchase-replay.js';
import type { FulfillmentStore, LockedShopOrder, OrderReader } from '../application/order-store.js';
import { aggregate, type ShopOrder, type Step } from '../domain/order.js';

const snapshot = { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead };
const children = { shopOrders: { select: { status: true } } };
const parties = {
  order: { select: { userId: true, paymentStatus: true } },
  shop: { select: { ownerId: true } },
};

function order({ shopOrders, ...row }: Prisma.OrderGetPayload<{ include: typeof children }>) {
  return { ...row, totalAmount: cents(row.totalAmount), status: aggregate(shopOrders.map(s => s.status)) };
}

function shopOrder({ order, shop, ...row }: Prisma.ShopOrderGetPayload<{ include: typeof parties }>, userId: string): ShopOrder {
  return {
    ...row, status: row.status as Step, subtotal: cents(row.subtotal),
    buyer: order.userId === userId, merchant: shop.ownerId === userId, paid: order.paymentStatus === 'paid',
  };
}

function progress(status?: string): Prisma.OrderWhereInput {
  if (!status) return {};
  const all = (value: string) => ({ shopOrders: { every: { status: value } } });
  if (status === 'completed') return all('delivered');
  if (status === 'partially_completed') return {
    shopOrders: { some: { status: 'delivered' } }, NOT: all('delivered'),
  };
  if (status === 'processing') return {
    shopOrders: { none: { status: 'delivered' } }, NOT: [all('pending'), all('confirmed')],
  };
  return all(status);
}

async function accessible(tx: Prisma.TransactionClient, id: string, userId: string) {
  const row = await tx.shopOrder.findFirst({
    where: { id, OR: [{ shop: { ownerId: userId } }, { order: { userId } }] }, include: parties,
  });
  if (!row) throw new PurchaseNotFound();
  return shopOrder(row, userId);
}

export class PrismaOrderRepository implements OrderReader, FulfillmentStore {
  constructor(private readonly prisma: PrismaClient, private readonly history: PurchaseHistory) {}

  orders(userId: string, query: HistoryQuery) {
    return this.prisma.$transaction(async tx => {
      const page = this.history.page(userId, 'orders', query);
      const rows = await tx.order.findMany({
        where: { userId, createdAt: page.createdAt, ...progress(query.status) }, include: children, ...page.options,
      });
      return page.finish(rows.map(order));
    }, snapshot);
  }

  order(userId: string, id: string) {
    return this.prisma.$transaction(async tx => {
      const row = await tx.order.findFirst({ where: { id, userId }, include: children });
      if (!row) throw new PurchaseNotFound();
      return order(row);
    }, snapshot);
  }

  shops(userId: string, scope: { shopId: string } | { orderId: string }, query: HistoryQuery) {
    return this.prisma.$transaction(async tx => {
      const parent = 'shopId' in scope
        ? await tx.shop.findFirst({ where: { id: scope.shopId, ownerId: userId }, select: { id: true } })
        : await tx.order.findFirst({ where: { id: scope.orderId, userId }, select: { id: true } });
      if (!parent) throw new PurchaseNotFound();
      const page = this.history.page(userId, JSON.stringify(scope), query);
      const rows = await tx.shopOrder.findMany({
        where: { ...scope, status: query.status, createdAt: page.createdAt }, include: parties, ...page.options,
      });
      return page.finish(rows.map(row => shopOrder(row, userId)));
    }, snapshot);
  }

  shopOrder(userId: string, id: string) {
    return this.prisma.$transaction(tx => accessible(tx, id, userId), snapshot);
  }

  items(userId: string, id: string, query: HistoryQuery) {
    return this.prisma.$transaction(async tx => {
      const parent = await accessible(tx, id, userId);
      const page = this.history.page(userId, 'items:' + id, query);
      const rows = await tx.orderItem.findMany({
        where: { shopOrderId: id, shopId: parent.shopId }, ...page.options,
      });
      return page.finish(rows.map(row => ({
        ...row, unitPrice: cents(row.unitPrice), totalAmount: cents(row.totalAmount),
        variantAttributes: row.variantAttributes as Record<string, string>,
      })));
    }, snapshot);
  }

  withShopOrder(userId: string, id: string, work: (row: LockedShopOrder) => Promise<ShopOrder>) {
    return this.prisma.$transaction(async tx => {
      await lockBuyer(tx, userId);
      const target = await tx.shopOrder.findFirst({
        where: { id, shop: { ownerId: userId } }, select: { orderId: true },
      });
      if (!target) throw new PurchaseNotFound();
      const { orderId } = target;
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM shop_orders WHERE id = ${id}::uuid FOR UPDATE`;
      const current = await accessible(tx, id, userId);
      if (!current.merchant) throw new PurchaseNotFound();
      return work({
        current,
        async advance(status) {
          const result = await tx.shopOrder.update({ where: { id }, data: { status }, include: parties });
          await tx.order.update({ where: { id: orderId }, data: { updatedAt: new Date() } });
          return shopOrder(result, userId);
        },
      });
    });
  }
}
