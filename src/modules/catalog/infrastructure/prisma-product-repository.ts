import { Prisma, type PrismaClient } from '@prisma/client';
import type { ProductQuery } from '../application/category-store.js';
import type {
  LockedProduct, ProductCreation, ProductReader, ProductTransactions, ProductWriter,
} from '../application/product-store.js';
import { CatalogUnavailable, requireAccess } from '../domain/category.js';
import { ProductConflict, requireProductAccess, type CatalogProduct } from '../domain/product.js';
import type { SignedCursor } from '../../../shared/infrastructure/signed-cursor.js';
import { lockProduct, lockShop, catalogWrite } from './catalog-locks.js';
import { selectProducts } from './select-products.js';

type Tx = Prisma.TransactionClient;
const snapshot = { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead };

async function readProduct(tx: Tx, productId: string, ownerId?: string) {
  const [product] = await selectProducts(tx, { productId }, { ownerId, limit: 1, sort: 'created_at' }, undefined, 1);
  if (!product) throw new CatalogUnavailable();
  return product;
}

export class PrismaProductRepository implements ProductReader, ProductWriter, ProductTransactions {
  constructor(private readonly prisma: PrismaClient, private readonly cursors: SignedCursor) {}

  find(id: string, ownerId?: string) {
    return this.prisma.$transaction(async tx => {
      const target = await tx.product.findUnique({
        where: { id }, select: { status: true, shop: { select: { ownerId: true, status: true } } },
      });
      if (!target) throw new CatalogUnavailable();
      requireProductAccess(target.shop, target.status, ownerId);
      return readProduct(tx, id, ownerId);
    }, snapshot);
  }

  list(query: ProductQuery, shopId?: string) {
    return this.prisma.$transaction(async tx => {
      let writable = false;
      if (shopId) {
        const shop = await tx.shop.findUnique({ where: { id: shopId }, select: { ownerId: true, status: true } });
        if (!shop) throw new CatalogUnavailable();
        requireAccess(shop, query.ownerId);
        writable = !!query.ownerId && shop.status !== 'archived';
      } else if (query.ownerId) {
        throw new CatalogUnavailable();
      }
      const cursor = this.cursors.forCollection('products:' + (shopId ?? 'public'), query);
      const rows = await selectProducts(tx, { shopId }, query, cursor.anchor, cursor.take);
      return { ...cursor.finish(rows), writable };
    }, snapshot);
  }

  withShop(shopId: string, userId: string, work: (row: ProductCreation) => Promise<CatalogProduct>) {
    return catalogWrite(this.prisma, userId, ProductConflict, async tx => work({
      shop: await lockShop(tx, shopId),
      async createWithVariant({ initialVariant, ...details }) {
        const { id } = await tx.product.create({ data: { ...details, shopId }, select: { id: true } });
        await tx.productVariant.create({
          data: { ...initialVariant, price: BigInt(initialVariant.price), shopId, productId: id },
        });
        return readProduct(tx, id, userId);
      },
    }));
  }

  withProduct<T>(id: string, userId: string, work: (row: LockedProduct) => Promise<T>) {
    return catalogWrite(this.prisma, userId, ProductConflict, async tx => {
      const { shop, status } = await lockProduct(tx, id);
      requireProductAccess(shop, status, userId);
      // Prices and availability contribute to the management ETag.
      await tx.$queryRaw`SELECT id FROM product_variants WHERE product_id = ${id}::uuid
        AND archived_at IS NULL ORDER BY id FOR SHARE`;
      return work({
        shop, current: await readProduct(tx, id, userId),
        async save(data) {
          await tx.product.update({ where: { id }, data });
          return readProduct(tx, id, userId);
        },
        async archive() {
          await tx.product.update({ where: { id }, data: { status: 'archived' } });
        },
      });
    });
  }
}
