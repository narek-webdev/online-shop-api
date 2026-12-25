import { allowedMethods, body, noBody, noFilters, validateRead } from './shared/http/request.js';
import type { OrderController } from './modules/orders/http/order-controller.js';
import { orderRoutes } from './modules/orders/http/order-routes.js';
import type { PaymentController } from './modules/payments/http/payment-controller.js';
import { paymentRoutes } from './modules/payments/http/payment-routes.js';
import type { CartController } from './modules/cart/http/cart-controller.js';
import { cartRoutes } from './modules/cart/http/cart-routes.js';
import type { VariantController } from './modules/catalog/http/variant-controller.js';
import type { ProductController } from './modules/catalog/http/product-controller.js';
import type { CategoryController } from './modules/catalog/http/category-controller.js';
import { catalogRoutes } from './modules/catalog/http/catalog-routes.js';
import type { GetCurrentUser } from './modules/identity/application/get-current-user.js';
import { bearer } from './shared/http/bearer.js';
import { shopRoutes } from './modules/shops/http/shop-routes.js';
import { createAction } from './modules/shops/http/shop-response.js';
import type { ShopController } from './modules/shops/http/shop-controller.js';
import type { DesignController } from './modules/shops/http/design-controller.js';
import type { SessionController } from './modules/identity/http/session-controller.js';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { swaggerRoutes } from './shared/http/swagger.js';
import type { UserController } from './modules/identity/http/user-controller.js';
import { handleError, problem } from './shared/http/problem.js';
import { link, mediaType } from './shared/http/representation.js';

export function createApp(
  users: UserController, sessions: SessionController, identity: GetCurrentUser,
  shops: ShopController, designs: DesignController, categories: CategoryController, products: ProductController,
  variants: VariantController, cart: CartController, orders: OrderController, payments: PaymentController,
) {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', 'strong');

  app.use(swaggerRoutes());
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  const api = express.Router();
  api.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store').vary('Accept').vary('Authorization');
    if (!req.accepts(mediaType)) return problem(res, 406, 'not-acceptable', 'Set Accept to ' + mediaType + ' or */*.');
    if (req.method === 'GET' || req.method === 'HEAD') return validateRead(req, res, next);
    if (req.method === 'DELETE') return noBody(req, res, next);
    next();
  });
  api.get('/', noFilters, async (req, res) => {
    const token = bearer(req.get('Authorization'));
    const user = token && await identity.execute(token);
    if (!req.get('Authorization')) res.set('Cache-Control', 'public, max-age=60');
    res.type(mediaType).json({
      data: {},
      links: [
        link('self', '/'), link('shops', '/shops'), link('products', '/products'),
        ...(user ? [link('profile', '/users/me'), link('my-shops', '/users/me/shops'), link('cart', '/users/me/cart'), link('orders', '/orders')] : []),
      ],
      actions: user ? [createAction] : [{
        rel: 'create', method: 'POST', href: '/api/v1/users', content_type: 'application/json',
        fields: ['name', 'surname', 'email', 'password'].map(name => ({
          name, type: 'string', required: true,
        })),
        headers: [],
      }, {
        rel: 'issue-token', method: 'POST', href: '/api/v1/auth/tokens', content_type: 'application/json',
        fields: [
          { name: 'grant_type', type: 'string', required: true, enum: ['credentials'] },
          { name: 'email', type: 'string', required: true },
          { name: 'password', type: 'string', required: true },
        ],
        headers: [],
      }],
    });
  });
  const limit = () => rateLimit({
    windowMs: 60_000, limit: 15, standardHeaders: true, legacyHeaders: false,
    handler: (_req, res) => problem(res, 429, 'rate-limit', 'Try again later.'),
  });
  allowedMethods(api, [['/', 'GET, HEAD']]);
  const json = body('application/json');
  api.use(shopRoutes(shops, designs, identity, limit));
  api.use(catalogRoutes(categories, products, variants, identity, limit));
  api.use(cartRoutes(cart, identity, limit));
  api.use(orderRoutes(orders, identity, limit));
  api.use(paymentRoutes(payments, identity, limit));
  api.post('/auth/tokens', limit(), noFilters, json, sessions.issue);
  api.delete('/auth/tokens/current', limit(), noFilters, sessions.revoke);
  api.get('/users/me', noFilters, users.current);
  api.delete('/users/me', limit(), noFilters, users.close);
  api.patch('/users/me', limit(), noFilters, body('application/merge-patch+json'), users.update);
  api.post('/users', limit(), noFilters, json, users.register);
  allowedMethods(api, [
    ['/users', 'POST'], ['/auth/tokens', 'POST'], ['/auth/tokens/current', 'DELETE'], ['/users/me', 'GET, HEAD, PATCH, DELETE'],
  ]);
  app.use('/api/v1', api);
  app.use((_req, res) => problem(res, 404, 'not-found', 'Route unavailable.'));
  app.use(handleError);
  return app;
}
