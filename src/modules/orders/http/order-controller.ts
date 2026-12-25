import { uuid } from '../../../shared/http/request.js';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import { historyResponse } from '../../../shared/http/purchases.js';
import { problem } from '../../../shared/http/problem.js';
import { entityTag, sendRepresentation } from '../../../shared/http/representation.js';
import type { AdvanceFulfillment } from '../application/advance-fulfillment.js';
import type { Checkout } from '../application/checkout.js';
import type { GetOrder } from '../application/get-order.js';
import type { GetShopOrder } from '../application/get-shop-order.js';
import type { ListOrderItems } from '../application/list-order-items.js';
import type { ListOrders } from '../application/list-orders.js';
import type { ListOrderShops } from '../application/list-order-shops.js';
import type { ListShopSales } from '../application/list-shop-sales.js';
import { orderItemResponse, orderResponse, shopResponse } from './order-response.js';

const selection = z.strictObject({
  cart_version: z.string().min(1).max(128),
  item_ids: z.array(uuid).min(1).max(100).refine(ids => new Set(ids).size === ids.length, 'Supply each cart item ID only once.'),
});
const change = z.strictObject({ status: z.enum(['confirmed', 'processing', 'shipped', 'delivered']) });
const conflicts = {
  'stale-cart': 'Reload the cart and review current prices and availability.',
  'invalid-selection': 'Select items from your current cart.',
  unavailable: 'One or more selected items are unavailable.',
  overflow: 'The order exceeds the supported amount.',
};

export class OrderController {
  constructor(
    private readonly checkout: Checkout,
    private readonly listOrders: ListOrders,
    private readonly getOrder: GetOrder,
    private readonly listOrderShops: ListOrderShops,
    private readonly listShopSales: ListShopSales,
    private readonly getShopOrder: GetShopOrder,
    private readonly advanceFulfillment: AdvanceFulfillment,
    private readonly listOrderItems: ListOrderItems,
  ) {}

  create: RequestHandler = async (req, res) => {
    const { cart_version, item_ids } = selection.parse(req.body);
    const result = await this.checkout.execute(res.locals.ownerId, res.locals.key, {
      cartVersion: cart_version, itemIds: item_ids,
    });
    if ('conflict' in result) return problem(res, 409, result.conflict, conflicts[result.conflict]);
    res.status(201).location('/api/v1/orders/' + result.order.id);
    sendRepresentation(res, orderResponse(result.order));
  };

  list: RequestHandler = async (_req, res) => {
    const { ownerId, query } = res.locals;
    const page = await this.listOrders.execute(ownerId, query);
    sendRepresentation(res, historyResponse('/orders', query, page.next, page.items.map(orderResponse)));
  };

  get: RequestHandler = async (_req, res) => {
    sendRepresentation(res, orderResponse(await this.getOrder.execute(res.locals.ownerId, res.locals.orderId)));
  };

  shops: RequestHandler = async (_req, res) => {
    const { ownerId, query, orderId, shopId } = res.locals;
    const path = shopId ? '/shops/' + shopId + '/orders' : '/orders/' + orderId + '/shop-orders';
    const page = shopId
      ? await this.listShopSales.execute(ownerId, shopId, query)
      : await this.listOrderShops.execute(ownerId, orderId, query);
    sendRepresentation(res, historyResponse(path, query, page.next, page.items.map(shopResponse)));
  };

  shop: RequestHandler = async (_req, res) => {
    sendRepresentation(res, shopResponse(await this.getShopOrder.execute(res.locals.ownerId, res.locals.shopOrderId)));
  };

  advance: RequestHandler = async (req, res) => {
    const { ownerId, shopOrderId, expected } = res.locals;
    const row = await this.advanceFulfillment.execute(ownerId, shopOrderId,
      current => entityTag(shopResponse(current)) === expected, change.parse(req.body).status);
    sendRepresentation(res, shopResponse(row));
  };

  items: RequestHandler = async (_req, res) => {
    const { ownerId, shopOrderId, query } = res.locals;
    const page = await this.listOrderItems.execute(ownerId, shopOrderId, query);
    sendRepresentation(res, historyResponse('/shop-orders/' + shopOrderId + '/items', query, page.next,
      page.items.map(orderItemResponse)));
  };
}
