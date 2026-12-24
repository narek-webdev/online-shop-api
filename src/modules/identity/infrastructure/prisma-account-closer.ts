import type { PrismaClient } from '@prisma/client';
import type { AccountCloser, ClosureResult } from '../application/close-account.js';
import type { UserProfile } from '../domain/user.js';

export class PrismaAccountCloser implements AccountCloser {
  constructor(private readonly prisma: PrismaClient) {}

  closeIfCurrent(current: UserProfile, accessHash: string): Promise<ClosureResult> {
    return this.prisma.$transaction(async (tx): Promise<ClosureResult> => {
      // Serialize closure with profile edits and new sessions before checking the current state.
      const [user] = await tx.$queryRaw<UserProfile[]>`
        SELECT id, name, surname, email, created_at AS "createdAt", updated_at AS "updatedAt"
        FROM users WHERE id = ${current.id}::uuid AND deleted_at IS NULL FOR UPDATE
      `;
      if (!user) return 'unauthorized';
      const [session] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM auth_sessions
        WHERE user_id = ${user.id}::uuid AND access_hash = ${accessHash}
          AND access_expires_at > clock_timestamp()
        FOR UPDATE
      `;
      if (!session) return 'unauthorized';
      if (user.updatedAt.getTime() !== current.updatedAt.getTime() ||
          user.name !== current.name || user.surname !== current.surname || user.email !== current.email) {
        return 'stale';
      }

      const shops = await tx.$queryRaw<{ status: string }[]>`
        SELECT status FROM shops WHERE owner_id = ${user.id}::uuid ORDER BY id FOR UPDATE
      `;
      if (shops.some(shop => shop.status === 'active')) return 'active-shop';

      const purchase = await tx.order.findFirst({
        where: {
          userId: user.id,
          OR: [{ paymentStatus: 'unpaid' }, { shopOrders: { some: { status: { not: 'delivered' } } } }],
        },
        select: { id: true },
      });
      if (purchase) return 'outstanding-order';

      const sale = await tx.shopOrder.findFirst({
        where: {
          shop: { ownerId: user.id },
          OR: [{ status: { not: 'delivered' } }, { order: { paymentStatus: 'unpaid' } }],
        },
        select: { id: true },
      });
      if (sale) return 'outstanding-order';

      await tx.user.update({
        where: { id: user.id },
        data: { deletedAt: new Date(), sessions: { deleteMany: {} } },
        select: { id: true },
      });
      return 'closed';
    });
  }
}
