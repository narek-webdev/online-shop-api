import { Prisma, type Payment as Row, type PrismaClient } from '@prisma/client';
import { cents, PurchaseNotFound, type HistoryQuery } from '../../../shared/application/purchases.js';
import { lockOffers } from '../../../shared/infrastructure/lock-offers.js';
import type { PurchaseHistory } from '../../../shared/infrastructure/purchase-history.js';
import { purchaseOnce } from '../../../shared/infrastructure/purchase-replay.js';
import type { LockedOrder, PaymentReader, PaymentResult, PaymentStore } from '../application/payment-store.js';
import type { Payment } from '../domain/payment.js';

function payment(row: Row): Payment {
  if (row.status !== 'succeeded' && row.status !== 'failed') throw new Error('Invalid payment state');
  return { ...row, amount: cents(row.amount), status: row.status };
}

export class PrismaPaymentRepository implements PaymentReader, PaymentStore {
  constructor(private readonly prisma: PrismaClient, private readonly history: PurchaseHistory) {}

  async find(userId: string, id: string) {
    const row = await this.prisma.payment.findFirst({ where: { id, order: { userId } } });
    if (!row) throw new PurchaseNotFound();
    return payment(row);
  }

  list(userId: string, orderId: string, query: HistoryQuery) {
    return this.prisma.$transaction(async tx => {
      const order = await tx.order.findFirst({ where: { id: orderId, userId }, select: { id: true } });
      if (!order) throw new PurchaseNotFound();
      const page = this.history.page(userId, 'payments:' + orderId, query);
      const rows = await tx.payment.findMany({
        where: { orderId, status: query.status, createdAt: page.createdAt }, ...page.options,
      });
      return page.finish(rows.map(payment));
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  payOnce(userId: string, orderId: string, key: string, work: (order: LockedOrder) => Promise<PaymentResult>) {
    const request = {
      userId, target: 'POST /orders/' + orderId + '/payments', requestKey: key, payload: '', hours: 168 as const,
    };
    return this.prisma.$transaction(tx => purchaseOnce(tx, request, async () => {
      const [order] = await tx.$queryRaw<{ amount: bigint; paid: boolean }[]>`
        SELECT total_amount::bigint AS amount, payment_status = 'paid' AS paid
        FROM orders WHERE id = ${orderId}::uuid AND user_id = ${userId}::uuid FOR UPDATE
      `;
      if (!order) throw new PurchaseNotFound();
      const quantities = Prisma.sql`
        SELECT i.variant_id, sum(i.qty)::integer AS required
        FROM order_items i JOIN shop_orders so ON so.id = i.shop_order_id
        WHERE so.order_id = ${orderId}::uuid GROUP BY i.variant_id
      `;
      let count = 0;
      return work({
        paid: order.paid, amount: cents(order.amount),
        async lockStock() {
          const needs = await tx.$queryRaw<{ variant_id: string; required: number }[]>(quantities);
          const ids = needs.map(row => row.variant_id);
          await lockOffers(tx, ids, true);
          const variants = await tx.productVariant.findMany({
            where: { id: { in: ids } }, select: { id: true, qty: true, archivedAt: true,
              product: { select: { status: true, shop: { select: { status: true } } } } },
          });
          const byId = new Map(variants.map(v => [v.id, v]));
          count = needs.length;
          return needs.map(need => {
            const v = byId.get(need.variant_id);
            return {
              required: need.required, available: v?.qty ?? 0,
              published: !!v && !v.archivedAt && v.product.status === 'active' && v.product.shop.status === 'active',
            };
          });
        },
        async record(status) {
          if (status === 'succeeded') {
            const changed = await tx.$executeRaw`
              UPDATE product_variants v SET qty = v.qty - n.required FROM (${quantities}) n
              WHERE v.id = n.variant_id AND v.qty >= n.required
            `;
            if (!count || changed !== count) throw new Error('Inventory changed during payment');
            await tx.order.update({ where: { id: orderId }, data: { paymentStatus: 'paid' } });
          }
          return payment(await tx.payment.create({ data: { orderId, status, amount: order.amount } }));
        },
      });
    }), { timeout: 15000 });
  }
}
