import type { Page } from '../../../shared/application/pagination.js';
import type { HistoryQuery } from '../../../shared/application/purchases.js';
import type { Order, OrderItem, ShopOrder, Step } from '../domain/order.js';

export interface OrderReader {
  orders(userId: string, query: HistoryQuery): Promise<Page<Order>>;
  order(userId: string, id: string): Promise<Order>;
  shops(userId: string, scope: { shopId: string } | { orderId: string }, query: HistoryQuery): Promise<Page<ShopOrder>>;
  shopOrder(userId: string, id: string): Promise<ShopOrder>;
  items(userId: string, id: string, query: HistoryQuery): Promise<Page<OrderItem>>;
}
export type LockedShopOrder = {
  current: ShopOrder;
  advance(status: Step): Promise<ShopOrder>;
};
export interface FulfillmentStore {
  withShopOrder(userId: string, id: string, work: (row: LockedShopOrder) => Promise<ShopOrder>): Promise<ShopOrder>;
}
