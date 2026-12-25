import { InvalidCursor } from '../application/pagination.js';
import { STATUS_CODES } from 'node:http';
import type { ErrorRequestHandler, Response } from 'express';
import { ZodError } from 'zod';
import { fieldErrors, type FieldError } from './validation.js';

export function problemBody(status: number, code: string, detail: string, instance: string, errors?: FieldError[]) {
  return {
    type: 'urn:online-shop:problem:' + code,
    title: STATUS_CODES[status],
    status, detail, instance, code,
    ...(errors?.length && { errors }),
  };
}

export function problem(res: Response, status: number, code: string, detail: string, errors?: FieldError[]) {
  const instance = res.req.originalUrl.split('?')[0] || '/';
  res.set('Cache-Control', 'private, no-store')
    .status(status).type('application/problem+json').json(problemBody(status, code, detail, instance, errors));
}

export function validationProblem(res: Response, fields: FieldError[], query = false) {
  const first = fields[0];
  const detail = first ? first.pointer + ' — ' + first.message : 'Check the request fields.';
  return problem(res, query ? 400 : 422, query ? 'invalid-query' : 'validation-error', detail, fields);
}

export function invalidQuery(res: Response, error: ZodError) {
  return validationProblem(res, fieldErrors(error, res.req.query, true), true);
}

const transient = new Set(['P1001', 'P1002', 'P1008', 'P1017', 'P2024', 'P2034', 'P2037', 'ECONNREFUSED', 'ETIMEDOUT']);

export const handleError: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof InvalidCursor) return problem(res, 400, 'invalid-cursor', 'Restart this listing without a cursor.');
  if (error instanceof ZodError) return validationProblem(res, fieldErrors(error, req.body, false));
  if (error?.type === 'entity.parse.failed') return problem(res, 400, 'invalid-json', 'Send valid JSON with double-quoted keys and no trailing commas.');
  if (error?.type === 'entity.too.large') return problem(res, 413, 'too-large', 'The request body must be at most 16 KiB.');
  if (error?.status === 415) return problem(res, 415, 'unsupported-content', 'Send JSON with a supported encoding such as UTF-8.');
  if (error?.status === 400 && error instanceof URIError) return problem(res, 400, 'invalid-path', 'Check the URL encoding in the request path.');
  if (error?.status === 400) return problem(res, 400, 'invalid-request', 'Check the request body and Content-Length header.');
  if (transient.has(error?.code) || transient.has(error?.errorCode)) {
    return problem(res.set('Retry-After', '5'), 503, 'service-unavailable', 'The service is temporarily unavailable. Retry after five seconds.');
  }
  console.error('Request failed', error?.name, error?.code);
  problem(res, 500, 'internal-error', 'Unexpected server error.');
};
