import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { swaggerRoutes } from './shared/http/swagger.js';
import type { UserController } from './modules/identity/http/user-controller.js';
import { handleError, problem } from './shared/http/problem.js';
import { link, mediaType } from './shared/http/representation.js';

export function createApp(users: UserController) {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', 'strong');

  app.use(swaggerRoutes());
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  const api = express.Router();
  api.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store').vary('Accept');
    if (!req.accepts(mediaType)) return problem(res, 406, 'not-acceptable', 'Expected ' + mediaType);
    next();
  });
  api.get('/', (req, res) => {
    if (!req.get('Authorization')) res.set('Cache-Control', 'public, max-age=60');
    res.type(mediaType).json({
      data: {},
      links: [link('self', '/')],
      actions: [{
        rel: 'create', method: 'POST', href: '/api/v1/users', content_type: 'application/json',
        fields: ['name', 'surname', 'email', 'password'].map(name => ({
          name, type: 'string', required: true,
        })),
        headers: [],
      }],
    });
  });
  api.post('/users', rateLimit({
    windowMs: 60_000, limit: 15, standardHeaders: true, legacyHeaders: false,
    handler: (_req, res) => problem(res, 429, 'rate-limit', 'Try again later.'),
  }), express.json({ limit: '16kb' }), users.register);
  api.all('/users', (_req, res) => {
    problem(res.set('Allow', 'POST'), 405, 'method-not-allowed', 'Use POST to register.');
  });
  app.use('/api/v1', api);
  app.use((_req, res) => problem(res, 404, 'not-found', 'Route unavailable.'));
  app.use(handleError);
  return app;
}
