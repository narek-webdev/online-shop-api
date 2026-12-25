import { pageFields } from './request.js';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { z } from 'zod';
import {
  AmountOverflow, PurchaseKeyConflict, PurchaseNotFound, PurchasePending, type HistoryQuery,
} from '../application/purchases.js';
import { invalidQuery, problem } from './problem.js';
import { pageLinks } from './representation.js';

const paging = z.strictObject({
  ...pageFields,
  sort: z.enum(['created_at', '-created_at']).default('-created_at'),
});
const timestamp = z.iso.datetime({ offset: true }).refine(value => Number.isFinite(Date.parse(value)), 'Use an RFC 3339 timestamp with a time zone.');
export function historyQuery(states?: readonly string[]): RequestHandler {
  const schema = states ? paging.extend({
    status: z.enum(states).optional(), created_from: timestamp.optional(), created_to: timestamp.optional(),
  }).refine(q => !q.created_from || !q.created_to || Date.parse(q.created_from) < Date.parse(q.created_to),
    { path: ['created_to'], message: 'created_to must be later than created_from.' })
    .transform(({ created_from, created_to, ...q }) => ({ ...q, createdFrom: created_from, createdTo: created_to }))
    : paging;
  return (req, res, next) => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) return invalidQuery(res, parsed.error);
    res.locals.query = parsed.data;
    next();
  };
}

export function historyResponse(path: string, query: HistoryQuery, next: string | null, data: object[]) {
  const params = new URLSearchParams({ limit: String(query.limit), sort: query.sort });
  if (query.status) params.set('status', query.status);
  if (query.createdFrom) params.set('created_from', query.createdFrom);
  if (query.createdTo) params.set('created_to', query.createdTo);
  const links = pageLinks(path, query, params, next);
  return { data, links, actions: [], page: { limit: query.limit, next_cursor: next } };
}

export const purchaseErrors: ErrorRequestHandler = (error, _req, res, next) => {
  if (error instanceof PurchaseNotFound) return problem(res, 404, 'not-found', 'Resource unavailable.');
  if (error instanceof PurchaseKeyConflict) return problem(res, 409, 'key-conflict', 'Use a new key for a different request.');
  if (error instanceof PurchasePending) {
    return problem(res.set('Retry-After', '1'), 409, 'request-pending', 'Retry the same request after one second.');
  }
  if (error instanceof AmountOverflow) return problem(res, 409, 'amount-overflow', 'Amount exceeds the supported range.');
  next(error);
};
