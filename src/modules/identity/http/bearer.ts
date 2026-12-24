import type { Response } from 'express';
import { problem } from '../../../shared/http/problem.js';

export function bearer(header?: string) {
  return /^Bearer +([a-z0-9_-]+)$/i.exec(header ?? '')?.[1];
}

export function unauthorized(res: Response) {
  return problem(res.set('WWW-Authenticate', 'Bearer'), 401, 'unauthorized', 'A valid access token is required.');
}
