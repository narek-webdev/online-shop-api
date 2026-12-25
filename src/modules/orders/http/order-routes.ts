import { Router, type ErrorRequestHandler, type RequestHandler } from 'express';
import {
  allowedMethods, authenticateUser, body, noFilters, parseId, requestKey, requireVersion,
} from '../../../shared/http/request.js';
import { historyQuery, purchaseErrors } from '../../../shared/http/purchases.js';
import { problem } from '../../../shared/http/problem.js';
import type { GetCurrentUser } from '../../identity/application/get-current-user.js';
import { InvalidFulfillment, orderStates, StaleShopOrder, steps } from '../domain/order.js';
import type { OrderController } from './order-controller.js';

const version = requireVersion('Supply the shop order ETag in If-Match.');

const errors: ErrorRequestHandler = (error, _req, res, next) => {
  if (error instanceof StaleShopOrder) return problem(res, 412, 'stale-shop-order', 'Reload the shop order for its current ETag.');
  if (error instanceof InvalidFulfillment) {
    const detail = !error.paid ? 'Complete payment before advancing fulfillment.'
      : error.expected ? 'The next fulfillment status must be ' + error.expected + '.'
      : 'This shop order has already been delivered.';
    return problem(res, 409, 'invalid-fulfillment', detail);
  }
  next(error);
};

export function orderRoutes(controller: OrderController, identity: GetCurrentUser, limit: () => RequestHandler) {
  const router = Router();
  const auth = authenticateUser(identity);
  for (const name of ['orderId', 'shopId', 'shopOrderId']) router.param(name, parseId);
  const order = '/orders/:orderId';
  const shops = order + '/shop-orders';
  const sales = '/shops/:shopId/orders';
  const shop = '/shop-orders/:shopOrderId';
  const items = shop + '/items';
  router.get('/orders', auth, historyQuery(orderStates), controller.list);
  router.post('/orders', limit(), auth, noFilters, requestKey, body('application/json'), controller.create);
  router.get(order, auth, noFilters, controller.get);
  router.get(shops, auth, historyQuery(steps), controller.shops);
  router.get(sales, auth, historyQuery(steps), controller.shops);
  router.get(shop, auth, noFilters, controller.shop);
  router.patch(shop, limit(), auth, noFilters, version, body('application/merge-patch+json'), controller.advance);
  router.get(items, auth, historyQuery(), controller.items);
  allowedMethods(router, [
    ['/orders', 'GET, HEAD, POST'], [order, 'GET, HEAD'], [shops, 'GET, HEAD'], [sales, 'GET, HEAD'],
    [shop, 'GET, HEAD, PATCH'], [items, 'GET, HEAD'],
  ]);
  router.use(errors, purchaseErrors);
  return router;
}
