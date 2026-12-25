import { Prisma, type PrismaClient, type ProductVariant } from '@prisma/client';
import type {
  LockedVariant, VariantCreation, VariantQuery, VariantReader, VariantTransactions, VariantWriter,
} from '../application/variant-store.js';
import { CatalogUnavailable } from '../domain/category.js';
import { requireProductAccess } from '../domain/product.js';
import { editable, published, VariantConflict, type Variant, type VariantParent } from '../domain/variant.js';
import type { SignedCursor } from '../../../shared/infrastructure/signed-cursor.js';
import { lockProduct, catalogWrite } from './catalog-locks.js';

const snapshot = { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead };
const parentFields = { id: true, shopId: true, status: true, shop: { select: { ownerId: true, status: true } } };

function variant(row: ProductVariant, parent: VariantParent): Variant {
  if (row.price < 0n || row.price > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Invalid price');
  const attributes = row.attributes;
  if (!attributes || typeof attributes !== 'object' || Array.isArray(attributes) ||
      Object.values(attributes).some(value => typeof value !== 'string')) throw new Error('Invalid attributes');
  return {
    id: row.id, productId: row.productId, createdAt: row.createdAt, updatedAt: row.updatedAt,
    attributes: attributes as Record<string, string>, sku: row.sku, price: Number(row.price), qty: row.qty,
    archived: !!row.archivedAt, published: published(parent), writable: editable(parent) && !row.archivedAt,
  };
}

export class PrismaVariantRepository implements VariantReader, VariantWriter, VariantTransactions {
  constructor(private readonly prisma: PrismaClient, private readonly cursors: SignedCursor) {}

  find(id: string, ownerId?: string) {
    return this.prisma.$transaction(async tx => {
      const row = await tx.productVariant.findUnique({ where: { id }, include: { product: { select: parentFields } } });
      if (!row || (row.archivedAt && row.product.shop.ownerId !== ownerId)) throw new CatalogUnavailable();
      requireProductAccess(row.product.shop, row.product.status, ownerId);
      return variant(row, row.product);
    }, snapshot);
  }

  list(productId: string, query: VariantQuery) {
    return this.prisma.$transaction(async tx => {
      const parent = await tx.product.findUnique({ where: { id: productId }, select: parentFields });
      if (!parent) throw new CatalogUnavailable();
      requireProductAccess(parent.shop, parent.status, query.ownerId);
      const where: Prisma.ProductVariantWhereInput = { productId, shopId: parent.shopId };
      if (!query.ownerId) where.archivedAt = null;
      if (query.isAvailable === true) {
        where.archivedAt = null;
        where.qty = { gt: 0 };
        if (!published(parent)) where.OR = [];
      } else if (query.isAvailable === false && published(parent)) {
        where.OR = [{ qty: 0 }, { archivedAt: { not: null } }];
      }
      const cursor = this.cursors.forCollection('variants:' + productId, query);
      const direction = query.sort === 'created_at' ? 'asc' : 'desc';
      const rows = await tx.productVariant.findMany({
        where, take: cursor.take, orderBy: [{ createdAt: direction }, { id: direction }],
        ...(cursor.anchor && { cursor: { id: cursor.anchor } }),
      });
      return { ...cursor.finish(rows.map(row => variant(row, parent))), writable: !!query.ownerId && editable(parent) };
    }, snapshot);
  }

  withParent(productId: string, userId: string, work: (row: VariantCreation) => Promise<Variant>) {
    return catalogWrite(this.prisma, userId, VariantConflict, async tx => {
      const parent = await lockProduct(tx, productId);
      return work({
        parent,
        async create(details) {
          const row = await tx.productVariant.create({
            data: { ...details, productId, shopId: parent.shopId, price: BigInt(details.price) },
          });
          return variant(row, parent);
        },
      });
    });
  }

  withVariant<T>(id: string, userId: string, work: (row: LockedVariant) => Promise<T>) {
    return catalogWrite(this.prisma, userId, VariantConflict, async tx => {
      const target = await tx.productVariant.findUnique({ where: { id }, select: { productId: true } });
      if (!target) throw new CatalogUnavailable();
      const { productId } = target;
      const parent = await lockProduct(tx, productId);
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM product_variants WHERE id = ${id}::uuid AND product_id = ${productId}::uuid
          AND shop_id = ${parent.shopId}::uuid FOR UPDATE
      `;
      if (!locked) throw new CatalogUnavailable();
      const row = await tx.productVariant.findUniqueOrThrow({ where: { id } });
      if (row.archivedAt && parent.shop.ownerId !== userId) throw new CatalogUnavailable();
      return work({
        parent, current: variant(row, parent),
        async save({ price, ...changes }) {
          const updated = await tx.productVariant.update({
            where: { id }, data: { ...changes, ...(price !== undefined && { price: BigInt(price) }) },
          });
          return variant(updated, parent);
        },
        hasSibling: async () => !!await tx.productVariant.findFirst({
          where: { productId, id: { not: id }, archivedAt: null }, select: { id: true },
        }),
        async archive() {
          await tx.productVariant.update({ where: { id }, data: { archivedAt: new Date() } });
        },
      });
    });
  }
}
