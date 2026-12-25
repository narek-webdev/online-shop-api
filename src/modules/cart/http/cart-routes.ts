import { Router, type ErrorRequestHandler, type RequestHandler } from 'express';
import { problem } from '../../../shared/http/problem.js';
import {
  allowedMethods, authenticateUser, body, noFilters, parseId, requestKey, requireVersion,
} from '../../../shared/http/request.js';
import type { GetCurrentUser } from '../../identity/application/get-current-user.js';
import {
  AdditionPending, CartNotFound, CartOverflow, KeyConflict, StaleCartItem, UnavailableItem,
} from '../domain/cart.js';
import type { CartController } from './cart-controller.js';
import { cartPath, itemsPath, mergePatch } from './cart-response.js';

const errors: ErrorRequestHandler = (error, _req, res, next) => {
  if (error instanceof CartNotFound) return problem(res, 404, 'cart-not-found', 'Cart or item unavailable.');
  if (error instanceof UnavailableItem) return problem(res, 409, 'unavailable-item', 'The requested quantity is unavailable.');
  if (error instanceof CartOverflow) return problem(res, 409, 'amount-overflow', 'The cart amount exceeds the supported range.');
  if (error instanceof KeyConflict) return problem(res, 409, 'key-conflict', 'Use a new key for a different request.');
  if (error instanceof AdditionPending) {
    return problem(res.set('Retry-After', '1'), 409, 'addition-pending', 'Retry the same request after one second.');
  }
  if (error instanceof StaleCartItem) return problem(res, 412, 'stale-item', 'Reload the cart item and use its current ETag.');
  next(error);
};

const version = requireVersion('Supply the cart item ETag in If-Match.');

export function cartRoutes(cart: CartController, identity: GetCurrentUser, limit: () => RequestHandler) {
  const router = Router();
  const itemPath = itemsPath + '/:itemId';
  const auth = authenticateUser(identity);
  router.param('itemId', parseId);
  router.get(cartPath, auth, noFilters, cart.get);
  router.get(itemsPath, auth, cart.list);
  router.post(itemsPath, limit(), auth, noFilters, requestKey, body('application/json'), cart.add);
  router.get(itemPath, auth, noFilters, cart.item);
  router.patch(itemPath, limit(), auth, noFilters, version, body(mergePatch), cart.update);
  router.delete(itemPath, limit(), auth, noFilters, version, cart.remove);
  allowedMethods(router, [
    [cartPath, 'GET, HEAD'], [itemsPath, 'GET, HEAD, POST'], [itemPath, 'GET, HEAD, PATCH, DELETE'],
  ]);
  router.use(errors);
  return router;
}
