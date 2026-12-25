export class CartNotFound extends Error {}
export class StaleCartItem extends Error {}
export class UnavailableItem extends Error {}
export class CartOverflow extends Error {}
export class KeyConflict extends Error {}
export class AdditionPending extends Error {}

export type Offer = {
  variantId: string;
  productId: string;
  shopId: string;
  price: bigint;
  stock: number;
  published: boolean;
};
export type Line = {
  id: string;
  cartId: string;
  createdAt: Date;
  updatedAt: Date;
  qty: number;
};
export type CartItem = Line & {
  variantId: string;
  productId: string;
  shopId: string;
  unitPrice: bigint;
  amount: bigint;
  isAvailable: boolean;
};
export type Cart = {
  id: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  itemsCount: number;
  totalAmount: number;
  version: string;
};

export function safeNumber(value: bigint) {
  if (value < 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) throw new CartOverflow();
  return Number(value);
}

export function available(offer: Offer, qty: number) {
  return offer.published && offer.stock >= qty;
}

export function priceLine(line: Line, offer: Offer): CartItem {
  return {
    id: line.id, cartId: line.cartId, createdAt: line.createdAt, updatedAt: line.updatedAt, qty: line.qty,
    variantId: offer.variantId, productId: offer.productId, shopId: offer.shopId,
    unitPrice: offer.price, amount: offer.price * BigInt(line.qty), isAvailable: available(offer, line.qty),
  };
}

export function totals(items: CartItem[]) {
  let units = 0n;
  let total = 0n;
  for (const item of items) {
    units += BigInt(item.qty);
    total += item.amount;
  }
  return { itemsCount: safeNumber(units), totalAmount: safeNumber(total) };
}
