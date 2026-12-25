import type { CatalogProduct } from '../domain/product.js';
import { link, pageLinks } from '../../../shared/http/representation.js';
import type { CategoryQuery, ProductQuery } from '../application/category-store.js';
import type { Category } from '../domain/category.js';

export const mergePatch = 'application/merge-patch+json';
const headers = [{ name: 'If-Match', required: true }];
const fields = (create: boolean) => ['name', 'slug', 'description'].map(name => ({
  name, type: 'string', required: create && name !== 'description',
}));

export function createAction(shopId: string) {
  return { rel: 'create-category', href: '/api/v1/shops/' + shopId + '/categories', method: 'POST',
    content_type: 'application/json', fields: fields(true), headers: [] };
}

export function categoryResponse(category: Category, manage: boolean, writable: boolean) {
  const path = '/categories/' + category.id;
  const suffix = manage ? '?view=manage' : '';
  const href = '/api/v1' + path;
  return {
    data: {
      id: category.id, shop_id: category.shopId, name: category.name, slug: category.slug,
      description: category.description, created_at: category.createdAt, updated_at: category.updatedAt,
    },
    links: [link('self', path + suffix), link('products', path + '/products' + suffix),
      link('shop', '/shops/' + category.shopId + suffix)],
    actions: writable ? [
      { rel: 'update', href, method: 'PATCH', content_type: mergePatch, fields: fields(false), headers },
      { rel: 'delete', href, method: 'DELETE', content_type: null, fields: [], headers },
    ] : [],
  };
}

export function createProductAction(shopId: string) {
  return {
    rel: 'create-product', href: '/api/v1/shops/' + shopId + '/products', method: 'POST',
    content_type: 'application/json', headers: [],
    fields: [
      { name: 'title', type: 'string', required: true }, { name: 'slug', type: 'string', required: true },
      { name: 'description', type: 'string', required: false }, { name: 'images', type: 'array', required: false },
      { name: 'initial_variant', type: 'object', required: true },
    ],
  };
}

export function productResponse(p: CatalogProduct, manage: boolean) {
  const path = '/products/' + p.id;
  const href = '/api/v1' + path;
  const suffix = manage ? '?view=manage' : '';
  return {
    data: {
      id: p.id, shop_id: p.shopId, title: p.title, description: p.description, slug: p.slug, images: p.images,
      status: p.status, min_price: p.minPrice, is_available: p.isAvailable, created_at: p.createdAt, updated_at: p.updatedAt,
    },
    links: [link('self', path + suffix), link('shop', '/shops/' + p.shopId + suffix),
      link('variants', path + '/variants' + suffix), link('categories', path + '/categories' + suffix)],
    actions: manage && !p.shopArchived && p.status !== 'archived' ? [
      { rel: 'update', href, method: 'PATCH', content_type: mergePatch, headers, fields: [
        ...['title', 'slug', 'description'].map(name => ({ name, type: 'string', required: false })),
        { name: 'images', type: 'array', required: false },
        { name: 'status', type: 'string', required: false, enum: ['draft', 'active'] },
      ] },
      { rel: 'archive', href, method: 'DELETE', content_type: null, fields: [], headers },
    ] : [],
  };
}

export function pagination(path: string, query: CategoryQuery | ProductQuery, next: string | null) {
  const params = new URLSearchParams({ limit: String(query.limit), sort: query.sort });
  if (query.ownerId) params.set('view', 'manage');
  if (query.q) params.set('q', query.q);
  if ('shopId' in query && query.shopId) params.set('shop_id', query.shopId);
  if ('status' in query && query.status) params.set('status', query.status);
  if ('categoryIds' in query) query.categoryIds?.forEach(id => params.append('category_id', id));
  if ('minPrice' in query && query.minPrice !== undefined) params.set('min_price', String(query.minPrice));
  if ('maxPrice' in query && query.maxPrice !== undefined) params.set('max_price', String(query.maxPrice));
  if ('isAvailable' in query && query.isAvailable !== undefined) params.set('is_available', String(query.isAvailable));
  const links = pageLinks(path, query, params, next);
  return { links, page: { limit: query.limit, next_cursor: next } };
}
