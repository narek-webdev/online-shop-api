import { STATUS_CODES } from 'node:http';
import type { ErrorRequestHandler, Response } from 'express';
import { ZodError } from 'zod';

export function problem(res: Response, status: number, code: string, detail: string) {
  res.set('Cache-Control', 'private, no-store')
    .status(status).type('application/problem+json').json({
      type: 'urn:online-shop:problem:' + code,
      title: STATUS_CODES[status],
      status,
      detail,
      instance: res.req.originalUrl.split('?')[0],
      code,
    });
}

export const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    return problem(res, 422, 'validation-error',
      'Invalid field: ' + (issue?.path.join('.') || 'request body'));
  }
  if (error.type === 'entity.parse.failed') return problem(res, 400, 'invalid-json', 'Invalid JSON.');
  if (error.type === 'entity.too.large') return problem(res, 413, 'too-large', 'Request too large.');
  if (error.status === 415) return problem(res, 415, 'unsupported-content', 'Unsupported encoding.');
  console.error('Request failed', error.name, error.code);
  problem(res, 500, 'internal-error', 'Unexpected server error.');
};
