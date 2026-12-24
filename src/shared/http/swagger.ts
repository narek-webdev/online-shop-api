import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Router, static as serveStatic } from 'express';
import { parse } from 'yaml';

// Keep the design contract available while exposing only implemented routes for testing.
export function swaggerRoutes() {
  const router = Router();
  const spec = parse(readFileSync('openapi.yaml', 'utf8'));
  const discovery = spec.paths['/'].get;
  discovery.description = 'Discover the available public actions.';
  const response = discovery.responses['200'].content['application/vnd.online-shop.v1+json'];
  response.example.links = response.example.links.filter((link: { rel: string }) => link.rel === 'self');
  spec.paths = {
    '/': { get: discovery },
    '/users': { post: spec.paths['/users'].post },
    '/users/me': spec.paths['/users/me'],
    '/auth/tokens': spec.paths['/auth/tokens'],
    '/auth/tokens/current': spec.paths['/auth/tokens/current'],
  };
  spec.tags = [{ name: 'Discovery' }, { name: 'Users' }, { name: 'Authentication' }];
  spec.info.description = 'Register, sign in and paste the access token into Authorize to view or edit your profile or sign out.';
  const html = readFileSync('index.html', 'utf8').replace('data-mode="preview"', 'data-mode="live"');

  router.use('/assets', serveStatic(resolve('assets')));
  router.use('/uml', serveStatic(resolve('uml')));
  for (const file of ['openapi.yaml', 'Online-Shop-API-Design-Review.md']) {
    router.get('/' + file, (_req, res) => res.sendFile(resolve(file)));
  }
  router.get('/live.json', (_req, res) => res.json(spec));
  router.get(['/', '/index.html', '/docs'], (req, res) => {
    if (req.path === '/docs/') return res.redirect('/docs');
    res.send(html);
  });
  return router;
}
