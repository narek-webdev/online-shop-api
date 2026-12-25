import { documentProblems } from './swagger-problems.js';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Router, static as serveStatic } from 'express';
import { parse } from 'yaml';

// Keep the design contract available while exposing only implemented routes for testing.
export function swaggerRoutes() {
  const router = Router();
  const spec = parse(readFileSync('openapi.yaml', 'utf8'));
  const discovery = spec.paths['/'].get;
  discovery.description = 'Discover products, shops and account actions. Sign in for profile, cart, orders and shop management links.';
  const categories = '/shops/{shopId}/categories';
  const paths = [
    '/', '/auth/tokens', '/auth/tokens/current', '/users', '/users/me',
    '/shops', '/users/me/shops', '/shops/{shopId}', '/shops/{shopId}/design', categories,
    '/products', '/shops/{shopId}/products', '/products/{productId}',
    '/products/{productId}/variants', '/variants/{variantId}',
    '/categories/{categoryId}', '/categories/{categoryId}/products',
    '/orders', '/orders/{orderId}', '/orders/{orderId}/shop-orders', '/shops/{shopId}/orders',
    '/shop-orders/{shopOrderId}', '/shop-orders/{shopOrderId}/items',
    '/orders/{orderId}/payments', '/payments/{paymentId}',
    '/users/me/cart', '/users/me/cart/items', '/users/me/cart/items/{itemId}',
    '/products/{productId}/categories', '/products/{productId}/categories/{categoryId}',
  ];
  spec.paths = Object.fromEntries(paths.map(path => [path, spec.paths[path]]));
  for (const path of paths) {
    const methods = Object.keys(spec.paths[path]);
    for (const method of methods) {
      documentProblems(path, methods, spec.paths[path][method], spec.components.responses);
    }
  }
  spec.info.description = [
    '1. Open **Authentication** → **POST /users** → **Try it out**. Set a unique email and password, then **Execute**.',
    '2. Use the same credentials in **POST /auth/tokens**. This tab applies the token until logout, account closure or reload.',
    '3. Copy IDs from responses. For **If-Match**, include the quotes from the latest GET ETag. Use **view=manage** for shop, design and catalog edits.',
    '4. Use a fresh **Idempotency-Key** for each cart addition, checkout and payment. Reuse it only for an identical retry.',
    '5. For checkout, copy **data.version** from the cart into **cart_version** and select cart item IDs. All amounts are in USD cents.',
    'For errors, check **code**, **detail** and **errors[].pointer**. Select an example under a response status to see common causes.',
  ].join('\n\n');
  const html = readFileSync('docs/site/index.html', 'utf8').replace('data-mode="preview"', 'data-mode="live"');

  router.use('/assets', serveStatic(resolve('docs/site/assets')));
  router.use('/uml', serveStatic(resolve('docs/diagrams')));
  router.get('/openapi.yaml', (_req, res) => res.sendFile(resolve('openapi.yaml')));
  router.get('/Online-Shop-API-Design-Review.md', (_req, res) =>
    res.sendFile(resolve('docs/api/Online-Shop-API-Design-Review.md')));
  router.get('/live.json', (_req, res) => res.json(spec));
  router.get(['/', '/index.html', '/docs'], (req, res) => {
    if (req.path === '/docs/') return res.redirect('/docs');
    res.send(html);
  });
  return router;
}
