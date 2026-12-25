import type { CatalogProduct } from '../domain/product.js';
import { Prisma } from '@prisma/client';
import type { ProductQuery } from '../application/category-store.js';

type Row = Omit<CatalogProduct, 'minPrice'> & { minPrice: bigint | null };

export async function selectProducts(
  tx: Prisma.TransactionClient, scope: { categoryId?: string; shopId?: string; productId?: string },
  query: ProductQuery, anchor: string | undefined, take: number,
): Promise<CatalogProduct[]> {
  const { q, sort, categoryIds, minPrice, maxPrice, isAvailable } = query;
  const filters: Prisma.Sql[] = [];
  const shopId = scope.shopId ?? query.shopId;
  if (shopId) filters.push(Prisma.sql`p.shop_id = ${shopId}::uuid`);
  if (scope.productId) filters.push(Prisma.sql`p.id = ${scope.productId}::uuid`);
  if (scope.categoryId) filters.push(Prisma.sql`EXISTS (SELECT 1 FROM product_categories pc
    WHERE pc.product_id = p.id AND pc.category_id = ${scope.categoryId}::uuid)`);
  if (query.ownerId) filters.push(Prisma.sql`s.owner_id = ${query.ownerId}::uuid`);
  else filters.push(Prisma.sql`p.status = 'active' AND s.status = 'active'`);
  if (query.status) filters.push(Prisma.sql`p.status = ${query.status}`);
  if (q) {
    const term = '%' + q.replace(/[\\%_]/g, '\\$&') + '%';
    filters.push(Prisma.sql`(p.title ILIKE ${term} OR p.slug ILIKE ${term} OR p.description ILIKE ${term})`);
  }
  if (categoryIds) {
    const ids = categoryIds.map(id => Prisma.sql`${id}::uuid`);
    filters.push(Prisma.sql`EXISTS (SELECT 1 FROM product_categories extra
      WHERE extra.product_id = p.id AND extra.category_id IN (${Prisma.join(ids)}))`);
  }
  const available = Prisma.sql`(p.status = 'active' AND s.status = 'active' AND variants.stocked)`;
  if (isAvailable !== undefined) filters.push(Prisma.sql`${available} = ${isAvailable}`);
  if (minPrice !== undefined || maxPrice !== undefined) filters.push(Prisma.sql`variants.in_range`);
  const field = sort.endsWith('title') ? Prisma.sql`p.title`
    : sort.endsWith('min_price') ? Prisma.sql`variants.minimum` : Prisma.sql`p.created_at`;
  const direction = sort.startsWith('-') ? Prisma.sql`DESC` : Prisma.sql`ASC`;
  // Keep the cursor row in the page so a removed or filtered anchor can be rejected.
  const start = anchor ? Prisma.sql`WHERE row_index >= (SELECT row_index FROM ranked WHERE id = ${anchor}::uuid)` : Prisma.empty;
  const rows = await tx.$queryRaw<Row[]>`
    WITH ranked AS (
      SELECT p.id, p.shop_id AS "shopId", p.created_at AS "createdAt", p.updated_at AS "updatedAt",
        p.title, p.description, p.slug, p.images, p.status, variants.minimum AS "minPrice",
        ${available} AS "isAvailable", (s.status = 'archived') AS "shopArchived",
        row_number() OVER (ORDER BY ${field} ${direction} NULLS LAST, p.id ${direction}) AS row_index
      FROM products p JOIN shops s ON s.id = p.shop_id
      CROSS JOIN LATERAL (
        SELECT min(v.price)::bigint AS minimum, coalesce(bool_or(v.qty > 0), false) AS stocked,
          bool_or(v.price BETWEEN ${BigInt(minPrice ?? 0)} AND ${BigInt(maxPrice ?? Number.MAX_SAFE_INTEGER)}) AS in_range
        FROM product_variants v WHERE v.product_id = p.id AND v.archived_at IS NULL
      ) variants
      WHERE ${Prisma.join(filters, ' AND ')}
    )
    SELECT id, "shopId", "createdAt", "updatedAt", title, description, slug, images, status, "minPrice", "isAvailable", "shopArchived"
    FROM ranked ${start} ORDER BY row_index LIMIT ${take}
  `;
  return rows.map(row => {
    const price = row.minPrice;
    if (price !== null && (price < 0n || price > BigInt(Number.MAX_SAFE_INTEGER))) throw new RangeError('Invalid price');
    return { ...row, minPrice: price === null ? null : Number(price) };
  });
}
