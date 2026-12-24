import type { SessionController } from './modules/identity/http/session-controller.js';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { swaggerRoutes } from './shared/http/swagger.js';
import type { UserController } from './modules/identity/http/user-controller.js';
import { handleError, problem } from './shared/http/problem.js';
import { link, mediaType } from './shared/http/representation.js';

export function createApp(users: UserController, sessions: SessionController) {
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
  const json = express.json({ limit: '16kb' });
  api.post('/auth/tokens', limit(), json, sessions.issue);
  api.delete('/auth/tokens/current', sessions.revoke);
  api.get('/users/me', users.current);
  api.delete('/users/me', limit(), users.close);
  api.patch('/users/me', express.json({
    type: 'application/merge-patch+json', limit: '16kb', strict: false,
  }), users.update);
  api.post('/users', limit(), json, users.register);
  for (const [path, method] of [
    ['/users', 'POST'], ['/auth/tokens', 'POST'], ['/auth/tokens/current', 'DELETE'], ['/users/me', 'GET, HEAD, PATCH, DELETE'],
  ] as const) {
    api.all(path, (_req, res) => {
      problem(res.set('Allow', method), 405, 'method-not-allowed', 'Use ' + method + '.');
    });
  }
  app.use('/api/v1', api);
  app.use((_req, res) => problem(res, 404, 'not-found', 'Route unavailable.'));
  app.use(handleError);
  return app;
}
