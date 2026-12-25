import { Prisma, type PrismaClient } from '@prisma/client';
import type { CategoryQuery, CategoryReader, CategorySource, ProductQuery } from '../application/category-store.js';
import { CatalogUnavailable, requireAccess } from '../domain/category.js';
import type { SignedCursor } from '../../../shared/infrastructure/signed-cursor.js';
import { selectProducts } from './select-products.js';

const shopFields = { id: true, ownerId: true, status: true };
const snapshot = { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead };

async function findCategory(tx: Prisma.TransactionClient, id: string, ownerId?: string) {
  const row = await tx.category.findUnique({ where: { id }, include: { shop: { select: shopFields } } });
  if (!row) throw new CatalogUnavailable();
  requireAccess(row.shop, ownerId);
  return row;
}

export class PrismaCategoryReader implements CategoryReader {
  constructor(private readonly prisma: PrismaClient, private readonly cursors: SignedCursor) {}

  async find(id: string, ownerId?: string) {
    const { shop, ...category } = await findCategory(this.prisma, id, ownerId);
    return { category, writable: !!ownerId && shop.status !== 'archived' };
  }

  list(source: CategorySource, query: CategoryQuery) {
    return this.prisma.$transaction(async tx => {
      const { ownerId, q, sort } = query;
      const productId = 'productId' in source ? source.productId : undefined;
      const product = productId && await tx.product.findUnique({
        where: { id: productId }, select: { status: true, shop: { select: shopFields } },
      });
      const shop = 'shopId' in source
        ? await tx.shop.findUnique({ where: { id: source.shopId }, select: shopFields })
        : product && product.shop;
      if (!shop || (product && product.status !== 'active' && ownerId !== shop.ownerId)) throw new CatalogUnavailable();
      requireAccess(shop, ownerId);
      const cursor = this.cursors.forCollection(productId ? 'product:' + productId : 'shop:' + shop.id, query);
      const where: Prisma.CategoryWhereInput = { shopId: shop.id };
      if (productId) where.productCategories = { some: { productId } };
      if (q) {
        const match = { contains: q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const };
        where.OR = [{ name: match }, { slug: match }, { description: match }];
      }
      const direction = sort.startsWith('-') ? 'desc' : 'asc';
      const rows = await tx.category.findMany({
        where, take: cursor.take,
        orderBy: [sort.endsWith('name') ? { name: direction } : { createdAt: direction }, { id: direction }],
        ...(cursor.anchor && { cursor: { id: cursor.anchor } }),
      });
      return { ...cursor.finish(rows), writable: !!ownerId && shop.status !== 'archived' };
    }, snapshot);
  }

  products(id: string, query: ProductQuery) {
    return this.prisma.$transaction(async tx => {
      const { shop } = await findCategory(tx, id, query.ownerId);
      const cursor = this.cursors.forCollection('category:' + id, query);
      const rows = await selectProducts(tx, { categoryId: id, shopId: shop.id }, query, cursor.anchor, cursor.take);
      return cursor.finish(rows);
    }, snapshot);
  }
}
