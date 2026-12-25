import { Router, type ErrorRequestHandler, type RequestHandler } from 'express';
import type { GetCurrentUser } from '../../identity/application/get-current-user.js';
import {
  allowedMethods, authenticateUser, body, noFilters, parseShopId, managementVersion as version,
} from '../../../shared/http/request.js';
import { invalidQuery, problem } from '../../../shared/http/problem.js';
import { ArchivedShop, OutstandingOrders, ShopNotFound, SlugConflict, StaleVersion } from '../domain/shop.js';
import type { ShopController } from './shop-controller.js';
import type { DesignController } from './design-controller.js';
import { ownerQuery, publicQuery, viewQuery } from './shop-input.js';
import { mergePatch } from './shop-response.js';

const errors: ErrorRequestHandler = (error, _req, res, next) => {
  if (error instanceof ShopNotFound) return problem(res, 404, 'shop-not-found', 'Shop unavailable.');
  if (error instanceof SlugConflict) return problem(res, 409, 'slug-conflict', 'This shop slug is unavailable.');
  if (error instanceof ArchivedShop) return problem(res, 409, 'archived-shop', 'Archived shops cannot be edited.');
  if (error instanceof OutstandingOrders) return problem(res, 409, 'outstanding-order', 'Resolve outstanding sales first.');
  if (error instanceof StaleVersion) return problem(res, 412, 'stale-version', 'Reload the management view and use its ETag.');
  next(error);
};

const listing = (manage: boolean): RequestHandler => (req, res, next) => {
  const query = (manage ? ownerQuery : publicQuery).safeParse(req.query);
  if (!query.success) return invalidQuery(res, query.error);
  res.locals.shopQuery = manage ? { ...query.data, ownerId: res.locals.ownerId } : query.data;
  if (!manage && !req.get('Authorization')) res.set('Cache-Control', 'public, max-age=60');
  next();
};

export function shopRoutes(
  shops: ShopController, designs: DesignController, identity: GetCurrentUser, limit: () => RequestHandler,
) {
  const router = Router();
  router.param('shopId', parseShopId);
  const authenticate = authenticateUser(identity);
  const view: RequestHandler = (req, res, next) => {
    const query = viewQuery.safeParse(req.query);
    if (!query.success) return invalidQuery(res, query.error);
    if (query.data.view === 'manage') return authenticate(req, res, next);
    if (!req.get('Authorization')) res.set('Cache-Control', 'public, max-age=60');
    next();
  };
  const json = body('application/json');
  const patch = body(mergePatch);
  const path = '/shops/:shopId';
  const design = path + '/design';
  router.get('/users/me/shops', authenticate, listing(true), shops.list);
  router.get('/shops', listing(false), shops.list);
  router.post('/shops', limit(), authenticate, noFilters, json, shops.create);
  router.get(path, view, shops.get);
  router.patch(path, limit(), authenticate, noFilters, version, patch, shops.update);
  router.delete(path, limit(), authenticate, noFilters, version, shops.archive);
  router.get(design, view, designs.get);
  router.put(design, limit(), authenticate, noFilters, version, json, designs.replace);
  router.patch(design, limit(), authenticate, noFilters, version, patch, designs.update);
  allowedMethods(router, [
    ['/users/me/shops', 'GET, HEAD'], ['/shops', 'GET, HEAD, POST'],
    [path, 'GET, HEAD, PATCH, DELETE'], [design, 'GET, HEAD, PUT, PATCH'],
  ]);
  router.use(errors);
  return router;
}
