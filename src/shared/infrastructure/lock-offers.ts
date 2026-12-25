import { Prisma } from '@prisma/client';

// Match catalog writes: shops first, products next, then variants in stable ID order.
export async function lockOffers(tx: Prisma.TransactionClient, ids: string[], payment: boolean) {
  if (!ids.length) return;
  const variants = Prisma.join(ids.map(id => Prisma.sql`${id}::uuid`));
  await tx.$queryRaw`
    SELECT id FROM shops WHERE id IN (SELECT shop_id FROM product_variants WHERE id IN (${variants}))
    ORDER BY id FOR SHARE
  `;
  await tx.$queryRaw`
    SELECT id FROM products WHERE id IN (SELECT product_id FROM product_variants WHERE id IN (${variants}))
    ORDER BY id FOR SHARE
  `;
  const mode = payment ? Prisma.sql`FOR UPDATE` : Prisma.sql`FOR SHARE`;
  await tx.$queryRaw`SELECT id FROM product_variants WHERE id IN (${variants}) ORDER BY id ${mode}`;
}
