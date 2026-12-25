import { Prisma } from '@prisma/client';
import { CartNotFound, priceLine, type Line, type Offer } from '../domain/cart.js';

type Tx = Prisma.TransactionClient;
export const variantFields = {
  id: true, productId: true, shopId: true, price: true, qty: true, archivedAt: true,
  product: { select: { status: true, shop: { select: { status: true } } } },
} as const;
type VariantRow = Prisma.ProductVariantGetPayload<{ select: typeof variantFields }>;

function offer(v: VariantRow): Offer {
  return {
    variantId: v.id, productId: v.productId, shopId: v.shopId, price: v.price, stock: v.qty,
    published: !v.archivedAt && v.product.status === 'active' && v.product.shop.status === 'active',
  };
}

export function line(row: Line & { productVariant: VariantRow }) {
  return priceLine(row, offer(row.productVariant));
}

export async function lockCart(tx: Tx, userId: string) {
  const [user] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM users WHERE id = ${userId}::uuid AND deleted_at IS NULL FOR KEY SHARE
  `;
  if (!user) throw new CartNotFound();
  const [cart] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM carts WHERE user_id = ${userId}::uuid FOR UPDATE
  `;
  if (!cart) throw new CartNotFound();
  return cart.id;
}

export async function lockOffer(tx: Tx, id: string) {
  const target = await tx.productVariant.findUnique({ where: { id }, select: { shopId: true, productId: true } });
  if (!target) return null;
  // Follow the catalog's shop, product, variant order. Shared locks never reserve stock.
  await tx.$queryRaw`SELECT id FROM shops WHERE id = ${target.shopId}::uuid FOR SHARE`;
  await tx.$queryRaw`SELECT id FROM products WHERE id = ${target.productId}::uuid FOR SHARE`;
  const [locked] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM product_variants WHERE id = ${id}::uuid AND product_id = ${target.productId}::uuid
      AND shop_id = ${target.shopId}::uuid FOR SHARE
  `;
  if (!locked) return null;
  return offer(await tx.productVariant.findUniqueOrThrow({ where: { id }, select: variantFields }));
}

export async function total(tx: Tx, cartId: string, except?: string) {
  const [row] = await tx.$queryRaw<{ amount: string }[]>`
    SELECT coalesce(sum(v.price::numeric * i.qty), 0)::text AS amount
    FROM cart_items i JOIN product_variants v ON v.id = i.variant_id
    WHERE i.cart_id = ${cartId}::uuid ${except ? Prisma.sql`AND i.id <> ${except}::uuid` : Prisma.empty}
  `;
  if (!row) throw new CartNotFound();
  return BigInt(row.amount);
}

export async function touch(tx: Tx, id: string) {
  await tx.cart.update({ where: { id }, data: { updatedAt: new Date() } });
}
