import { Prisma, type PrismaClient, type Shop as Row, type ShopDesign } from '@prisma/client';
import type {
  DesignReader, LockedShop, ShopCreator, ShopDirectory, ShopQuery, ShopReader, ShopTransactions,
} from '../application/shop-store.js';
import { ShopNotFound, SlugConflict, type Design, type Shop, type ShopDetails } from '../domain/shop.js';
import type { SignedCursor } from '../../../shared/infrastructure/signed-cursor.js';

function shop(row: Row): Shop {
  const { status } = row;
  if (status !== 'active' && status !== 'inactive' && status !== 'archived') throw new Error('Unknown shop status');
  return { ...row, status };
}

function design(row: ShopDesign): Design {
  const { themeType } = row;
  if (themeType !== 'light' && themeType !== 'dark') throw new Error('Unknown theme');
  return { ...row, themeType };
}

function visibility(ownerId?: string): Prisma.ShopWhereInput {
  return ownerId === undefined ? { status: 'active' } : { ownerId, user: { deletedAt: null } };
}

async function write<T>(operation: () => Promise<T>) {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new SlugConflict();
    }
    throw error;
  }
}

// Account closure locks users first, then their shops. Keep the same order for owner writes.
async function lockOwner(tx: Prisma.TransactionClient, ownerId: string) {
  const [owner] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM users WHERE id = ${ownerId}::uuid AND deleted_at IS NULL FOR KEY SHARE
  `;
  if (!owner) throw new ShopNotFound();
}

export class PrismaShopRepository implements ShopCreator, ShopDirectory, ShopReader, DesignReader, ShopTransactions {
  constructor(private readonly prisma: PrismaClient, private readonly cursors: SignedCursor) {}

  createWithDesign(ownerId: string, details: ShopDetails) {
    return write(() => this.prisma.$transaction(async tx => {
      await lockOwner(tx, ownerId);
      const row = await tx.shop.create({
        data: { ...details, user: { connect: { id: ownerId } }, shopDesign: { create: {} } },
      });
      return shop(row);
    }));
  }

  async find(id: string, ownerId?: string) {
    const row = await this.prisma.shop.findFirst({ where: { id, ...visibility(ownerId) } });
    return row && shop(row);
  }

  async findDesign(shopId: string, ownerId?: string) {
    const row = await this.prisma.shopDesign.findFirst({
      where: { shopId, shop: { ...visibility(ownerId), NOT: { status: 'archived' } } },
    });
    return row && design(row);
  }

  async list(query: ShopQuery) {
    const { ownerId, q, status, sort, limit } = query;
    const where = visibility(ownerId);
    if (ownerId && status) where.status = status;
    if (q) {
      const match = { contains: q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const };
      where.OR = [{ title: match }, { slug: match }, { description: match }];
    }
    const direction = sort.startsWith('-') ? 'desc' : 'asc';
    const page = this.cursors.bind(query, id => [id, ownerId, status, q, sort, limit]);
    const rows = await this.prisma.shop.findMany({
      where,
      orderBy: [sort.endsWith('title') ? { title: direction } : { createdAt: direction }, { id: direction }],
      ...(page.anchor && { cursor: { id: page.anchor } }),
      take: page.take,
    });
    return page.finish(rows.map(shop));
  }

  withOwnerLock<T>(id: string, ownerId: string, work: (record: LockedShop) => Promise<T>) {
    return write(() => this.prisma.$transaction(async tx => {
      await lockOwner(tx, ownerId);
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM shops WHERE id = ${id}::uuid AND owner_id = ${ownerId}::uuid FOR UPDATE
      `;
      if (!locked) throw new ShopNotFound();
      const current = await tx.shop.findUniqueOrThrow({ where: { id } });
      const where = { shopId: id };
      return work({
        shop: shop(current),
        design: async () => design(await tx.shopDesign.findUniqueOrThrow({ where })),
        hasOutstandingOrders: async () => Boolean(await tx.shopOrder.findFirst({
          where: { shopId: id, OR: [{ status: { not: 'delivered' } }, { order: { paymentStatus: 'unpaid' } }] },
          select: { id: true },
        })),
        save: async data => shop(await tx.shop.update({ where: { id }, data })),
        saveDesign: async data => design(await tx.shopDesign.update({ where, data })),
      });
    }));
  }
}
