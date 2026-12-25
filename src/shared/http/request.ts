import express, { type RequestHandler, type RequestParamHandler, type Response, type Router } from 'express';
import { z } from 'zod';
import type { GetCurrentUser } from '../../modules/identity/application/get-current-user.js';
import { bearer, unauthorized } from './bearer.js';
import { invalidQuery, problem, validationProblem } from './problem.js';

export const uuid = z.uuid().transform(value => value.toLowerCase());

export const pageFields = {
  limit: z.string().regex(/^[1-9]\d{0,2}$/).transform(Number).pipe(z.number().max(100)).default(20),
  cursor: z.string().min(1).max(1024).optional(),
};

export const parseId: RequestParamHandler = (_req, res, next, value, name) => {
  const id = uuid.safeParse(value);
  if (!id.success) return problem(res, 400, 'invalid-id', 'Expected a UUID for ' + name + '.');
  res.locals[name] = id.data;
  next();
};

const emptyQuery = z.strictObject({});
export const noFilters: RequestHandler = (req, res, next) => {
  const query = emptyQuery.safeParse(req.query);
  if (!query.success) return invalidQuery(res, query.error);
  next();
};

export const requestKey: RequestHandler = (req, res, next) => {
  const keys = req.headersDistinct['idempotency-key'];
  const value = keys?.[0];
  if (keys?.length !== 1 || !value?.trim() || value.length > 128) {
    return problem(res, 400, 'invalid-key', 'Supply one Idempotency-Key of 1 to 128 characters.');
  }
  res.locals.key = value;
  next();
};

export const parseShopId: RequestParamHandler = (_req, res, next, value) => {
  const parsed = uuid.safeParse(value);
  if (!parsed.success) return problem(res, 400, 'invalid-shop-id', 'Expected a shop UUID.');
  res.locals.shopId = parsed.data;
  next();
};

export function authenticateUser(identity: GetCurrentUser): RequestHandler {
  return async (req, res, next) => {
    const token = bearer(req.get('Authorization'));
    const user = token && await identity.execute(token);
    if (!user) return unauthorized(res);
    res.locals.ownerId = user.id;
    next();
  };
}

const validators = /^(?:\*|(?:W\/)?"[\x21\x23-\x7e\x80-\xff]*"(?:[ \t]*,[ \t]*(?:W\/)?"[\x21\x23-\x7e\x80-\xff]*")*)$/;

export const validateRead: RequestHandler = (req, res, next) => {
  const value = req.get('If-None-Match');
  if (value !== undefined && (value.length > 300 || !validators.test(value))) {
    return problem(res, 400, 'invalid-if-none-match', 'Omit If-None-Match or send a quoted ETag, a list of ETags or * (maximum 300 characters).');
  }
  noBody(req, res, next);
};

export const noBody: RequestHandler = (req, res, next) => {
  if (req.get('Transfer-Encoding') || Number(req.get('Content-Length') ?? 0) > 0) {
    return problem(res, 400, 'unexpected-body', 'Send this request without a body.');
  }
  next();
};

function validText(input: unknown) {
  const pending = [input];
  while (pending.length) {
    const value = pending.pop();
    if (typeof value === 'string' && /[\x00\uD800-\uDFFF]/u.test(value)) return false;
    if (value && typeof value === 'object') pending.push(...Object.keys(value), ...Object.values(value));
  }
  return true;
}

export function body(type: string): RequestHandler {
  const parse = express.json({ type, limit: '16kb', strict: false });
  return (req, res, next) => {
    if (!req.get('Transfer-Encoding') && !Number(req.get('Content-Length'))) {
      return problem(res, 400, 'missing-body', 'Supply a JSON request body.');
    }
    if (!req.is(type)) return problem(res, 415, 'unsupported-content', 'Expected ' + type + '.');
    parse(req, res, error => {
      if (error) return next(error);
      if (!validText(req.body)) {
        return validationProblem(res, [{ pointer: '/', code: 'invalid-text', message: 'Remove null characters and invalid Unicode.' }]);
      }
      next();
    });
  };
}

export function readVersion(res: Response, detail: string) {
  const expected = res.req.get('If-Match');
  if (expected === undefined) return problem(res, 428, 'precondition-required', detail);
  if (expected.length > 300 || !/^"[\x21\x23-\x7e\x80-\xff]*"$/.test(expected)) {
    return problem(res, 400, 'invalid-if-match', 'Supply one strong ETag in double quotes, exactly as returned by GET.');
  }
  return expected;
}

export function requireVersion(detail: string): RequestHandler {
  return (_req, res, next) => {
    const expected = readVersion(res, detail);
    if (expected === undefined) return;
    res.locals.expected = expected;
    next();
  };
}

export const managementVersion = requireVersion('Supply the quoted ETag from GET with view=manage.');

export function allowedMethods(router: Router, paths: [string, string][]) {
  for (const [path, methods] of paths) {
    router.all(path, (_req, res) => problem(res.set('Allow', methods), 405, 'method-not-allowed', 'Use ' + methods + '.'));
  }
}
