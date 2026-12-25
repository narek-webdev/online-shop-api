import { lockShop, catalogWrite } from './catalog-locks.js';
import { Prisma, type PrismaClient } from '@prisma/client';
import type { CategoryOperation, CategoryWriter } from '../application/create-category.js';
import type {
  CategoryTransactions, LockedCategory, Membership, MembershipTransactions,
} from '../application/category-store.js';
import { CatalogUnavailable, CategoryInUse, CategorySlugConflict } from '../domain/category.js';

type Tx = Prisma.TransactionClient;

async function lockCategory(tx: Tx, id: string, userId: string) {
  const [category] = await tx.$queryRaw<{ shopId: string }[]>`
    SELECT c.shop_id AS "shopId" FROM categories c JOIN shops s ON s.id = c.shop_id
    WHERE c.id = ${id}::uuid AND (s.owner_id = ${userId}::uuid OR s.status = 'active')
    FOR UPDATE OF c
  `;
  if (!category) throw new CatalogUnavailable();
  return category.shopId;
}

export class PrismaCategoryRepository implements CategoryWriter, CategoryTransactions, MembershipTransactions {
  constructor(private readonly prisma: PrismaClient) {}

  withShop(shopId: string, userId: string, operation: CategoryOperation) {
    return catalogWrite(this.prisma, userId, CategorySlugConflict, async tx => operation({
      ...await lockShop(tx, shopId),
      create: details => tx.category.create({ data: { ...details, shopId } }),
    }));
  }

  withCategory<T>(id: string, userId: string, work: (row: LockedCategory) => Promise<T>) {
    return catalogWrite(this.prisma, userId, CategorySlugConflict, async tx => {
      const target = await tx.category.findUnique({ where: { id }, select: { shopId: true } });
      if (!target) throw new CatalogUnavailable();
      const shop = await lockShop(tx, target.shopId);
      if (await lockCategory(tx, id, userId) !== target.shopId) throw new CatalogUnavailable();
      return work({
        shop,
        category: await tx.category.findUniqueOrThrow({ where: { id } }),
        save: data => tx.category.update({ where: { id }, data }),
        assigned: async () => !!await tx.productCategory.findFirst({ where: { categoryId: id } }),
        async remove() {
          try {
            await tx.category.delete({ where: { id } });
          } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') throw new CategoryInUse();
            throw error;
          }
        },
      });
    });
  }

  withMembership(productId: string, categoryId: string, userId: string, work: (row: Membership) => Promise<void>) {
    return catalogWrite(this.prisma, userId, CategorySlugConflict, async tx => {
      const product = await tx.product.findUnique({ where: { id: productId }, select: { shopId: true } });
      if (!product) throw new CatalogUnavailable();
      const { shopId } = product;
      const shop = await lockShop(tx, shopId);
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM products WHERE id = ${productId}::uuid AND shop_id = ${shopId}::uuid
          AND (${shop.ownerId === userId} OR status = 'active') FOR SHARE
      `;
      if (!locked) throw new CatalogUnavailable();
      const categoryShopId = await lockCategory(tx, categoryId, userId);
      const data = { shopId, productId, categoryId };
      return work({
        shop, shopId, categoryShopId,
        attach: async () => { await tx.productCategory.createMany({ data: [data], skipDuplicates: true }); },
        detach: async () => { await tx.productCategory.deleteMany({ where: data }); },
      });
    });
  }
}
