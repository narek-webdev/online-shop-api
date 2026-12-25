import type { Prisma } from '@prisma/client';
import { PurchaseKeyConflict, PurchaseNotFound, PurchasePending } from '../application/purchases.js';

type Request = { userId: string; target: string; requestKey: string; payload: string; hours: 24 | 168 };

export async function lockBuyer(tx: Prisma.TransactionClient, userId: string) {
  const [user] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM users WHERE id = ${userId}::uuid AND deleted_at IS NULL FOR KEY SHARE
  `;
  if (!user) throw new PurchaseNotFound();
}

export async function purchaseOnce<T>(
  tx: Prisma.TransactionClient, request: Request, work: () => Promise<T>,
): Promise<T> {
  const { userId, target, requestKey, payload, hours } = request;
  const scope = JSON.stringify([userId, target, requestKey]);
  const [lock] = await tx.$queryRaw<{ acquired: boolean }[]>`
    SELECT pg_try_advisory_xact_lock(hashtextextended(${scope}::text, 0)) AS acquired
  `;
  if (!lock?.acquired) throw new PurchasePending();
  await lockBuyer(tx, userId);
  await tx.$executeRaw`DELETE FROM purchase_replays WHERE user_id = ${userId}::uuid AND expires_at <= clock_timestamp()`;
  const prior = await tx.purchaseReplay.findUnique({ where: { userId_target_requestKey: { userId, target, requestKey } } });
  if (prior) {
    if (prior.payload !== payload) throw new PurchaseKeyConflict();
    return JSON.parse(prior.result, (key, value) => key === 'createdAt' || key === 'updatedAt' ? new Date(value) : value);
  }
  const result = await work();
  await tx.$executeRaw`
    INSERT INTO purchase_replays (user_id, target, request_key, payload, result, expires_at)
    VALUES (${userId}::uuid, ${target}, ${requestKey}, ${payload}, ${JSON.stringify(result)},
      clock_timestamp() + ${hours}::int * interval '1 hour')
  `;
  return result;
}
