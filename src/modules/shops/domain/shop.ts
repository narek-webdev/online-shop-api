export type ShopStatus = 'active' | 'inactive' | 'archived';
export type ShopDetails = { title: string; slug: string; description?: string };
export type ShopChanges = Partial<ShopDetails> & { status?: Exclude<ShopStatus, 'archived'> };
export type Shop = Required<ShopDetails> & {
  id: string;
  ownerId: string;
  status: ShopStatus;
  createdAt: Date;
  updatedAt: Date;
};

export type DesignFields = {
  themeType: 'light' | 'dark';
  fontFamily: string;
  fontSize: number;
  primaryColor: string;
  backgroundColor: string;
  textColor: string;
  buttonColor: string;
  buttonTextColor: string;
  buttonBorderRadius: number;
  cardBackgroundColor: string;
  cardBorderRadius: number;
};
export type Design = DesignFields & { shopId: string; createdAt: Date; updatedAt: Date };

export class ShopNotFound extends Error {}
export class SlugConflict extends Error {}
export class ArchivedShop extends Error {}
export class OutstandingOrders extends Error {}
export class StaleVersion extends Error {}

export function requireWritable(shop: Shop) {
  if (shop.status === 'archived') throw new ArchivedShop();
}
