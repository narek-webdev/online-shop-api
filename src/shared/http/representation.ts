import type { PageQuery } from '../application/pagination.js';
import type { Response } from 'express';
import { createHash } from 'node:crypto';

export const mediaType = 'application/vnd.online-shop.v1+json';

export function link(rel: string, path: string) {
  return { rel, href: '/api/v1' + path, type: mediaType };
}

export function entityTag(representation: object) {
  return '"' + createHash('sha256').update(JSON.stringify(representation)).digest('base64url') + '"';
}

export function sendRepresentation(res: Response, body: object) {
  res.set('ETag', entityTag(body)).type(mediaType).json(body);
}

export function pageLinks(
  path: string, query: PageQuery, params: URLSearchParams, next: string | null, extra: ReturnType<typeof link>[] = [],
) {
  if (query.cursor) params.set('cursor', query.cursor);
  const links = [link('self', path + '?' + params), ...extra];
  if (next) {
    params.set('cursor', next);
    links.push(link('next', path + '?' + params));
  }
  return links;
}
