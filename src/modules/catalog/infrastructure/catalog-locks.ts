import { Prisma, type PrismaClient } from '@prisma/client';
import { CatalogUnavailable, type Catalog } from '../domain/category.js';

type Tx = Prisma.TransactionClient;

async function lockUser(tx: Tx, userId: string) {
  // Match account closure's lock order and recheck the account after authentication.
  const [user] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM users WHERE id = ${userId}::uuid AND deleted_at IS NULL FOR KEY SHARE
  `;
  if (!user) throw new CatalogUnavailable();
}

export async function lockShop(tx: Tx, shopId: string) {
  const [shop] = await tx.$queryRaw<Catalog[]>`
    SELECT owner_id AS "ownerId", status FROM shops WHERE id = ${shopId}::uuid FOR SHARE
  `;
  if (!shop) throw new CatalogUnavailable();
  return shop;
}

// Serialize sibling archives with each other and with product publication.
export async function lockProduct(tx: Tx, id: string) {
  const target = await tx.product.findUnique({ where: { id }, select: { shopId: true } });
  if (!target) throw new CatalogUnavailable();
  const { shopId } = target;
  const shop = await lockShop(tx, shopId);
  const [locked] = await tx.$queryRaw<{ status: string }[]>`
    SELECT status FROM products WHERE id = ${id}::uuid AND shop_id = ${shopId}::uuid FOR UPDATE
  `;
  if (!locked) throw new CatalogUnavailable();
  return { id, shopId, shop, status: locked.status };
}

export async function catalogWrite<T>(
  prisma: PrismaClient, userId: string, Conflict: new () => Error, work: (tx: Tx) => Promise<T>,
) {
  try {
    return await prisma.$transaction(async tx => {
      await lockUser(tx, userId);
      return work(tx);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new Conflict();
    throw error;
  }
}
