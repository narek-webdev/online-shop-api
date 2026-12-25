import { Router, type RequestHandler } from 'express';
import {
  allowedMethods, authenticateUser, noBody, noFilters, parseId, requestKey,
} from '../../../shared/http/request.js';
import { historyQuery, purchaseErrors } from '../../../shared/http/purchases.js';
import type { GetCurrentUser } from '../../identity/application/get-current-user.js';
import { outcomes } from '../domain/payment.js';
import type { PaymentController } from './payment-controller.js';

export function paymentRoutes(controller: PaymentController, identity: GetCurrentUser, limit: () => RequestHandler) {
  const router = Router();
  const auth = authenticateUser(identity);
  router.param('orderId', parseId);
  router.param('paymentId', parseId);
  const payments = '/orders/:orderId/payments';
  const payment = '/payments/:paymentId';
  router.post(payments, limit(), auth, noFilters, requestKey, noBody, controller.pay);
  router.get(payments, auth, historyQuery(outcomes), controller.list);
  router.get(payment, auth, noFilters, controller.get);
  allowedMethods(router, [[payments, 'GET, HEAD, POST'], [payment, 'GET, HEAD']]);
  router.use(purchaseErrors);
  return router;
}
