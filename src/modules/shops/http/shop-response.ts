import { link, pageLinks } from '../../../shared/http/representation.js';
import type { ShopQuery } from '../application/shop-store.js';
import type { Design, Shop } from '../domain/shop.js';
import { designInput } from './shop-input.js';

export const mergePatch = 'application/merge-patch+json';
const validator = [{ name: 'If-Match', required: true }];
const field = (name: string, required = false) => ({ name, type: 'string', required });

export const createAction = {
  rel: 'create-shop', href: '/api/v1/shops', method: 'POST', content_type: 'application/json',
  fields: [field('title', true), field('slug', true), field('description')], headers: [],
};

export function shopResponse(shop: Shop, manage: boolean) {
  const path = '/shops/' + shop.id;
  const suffix = manage ? '?view=manage' : '';
  const links = [link('self', path + suffix)];
  if (shop.status !== 'archived') links.push(link('design', path + '/design' + suffix));
  links.push(link('products', path + '/products' + suffix), link('categories', path + '/categories' + suffix));
  if (manage) links.push(link('orders', path + '/orders'));
  const href = '/api/v1' + path;
  return {
    data: {
      id: shop.id, title: shop.title, slug: shop.slug, description: shop.description, status: shop.status,
      created_at: shop.createdAt, updated_at: shop.updatedAt,
      ...(manage && { owner_id: shop.ownerId }),
    },
    links,
    actions: manage && shop.status !== 'archived' ? [
      { rel: 'update', href, method: 'PATCH', content_type: mergePatch, headers: validator,
        fields: [field('title'), field('slug'), field('description'), { ...field('status'), enum: ['active', 'inactive'] }] },
      { rel: 'create-category', href: href + '/categories', method: 'POST', content_type: 'application/json',
        fields: [field('name', true), field('slug', true), field('description')], headers: [] },
      { rel: 'archive', href, method: 'DELETE', content_type: null, fields: [], headers: validator },
    ] : [],
  };
}

export function designResponse(d: Design, manage: boolean) {
  const path = '/shops/' + d.shopId;
  const suffix = manage ? '?view=manage' : '';
  return {
    data: {
      shop_id: d.shopId, created_at: d.createdAt, updated_at: d.updatedAt,
      theme_type: d.themeType, font_family: d.fontFamily, font_size: d.fontSize,
      primary_color: d.primaryColor, background_color: d.backgroundColor, text_color: d.textColor,
      button_color: d.buttonColor, button_text_color: d.buttonTextColor,
      button_border_radius: d.buttonBorderRadius, card_background_color: d.cardBackgroundColor,
      card_border_radius: d.cardBorderRadius,
    },
    links: [link('self', path + '/design' + suffix), link('shop', path + suffix)],
    actions: manage ? ['PUT', 'PATCH'].map(method => ({
      rel: method === 'PUT' ? 'replace' : 'update', href: '/api/v1' + path + '/design', method,
      content_type: method === 'PUT' ? 'application/json' : mergePatch, headers: validator,
      fields: Object.keys(designInput.shape).map(name => ({
        name, required: method === 'PUT', type: /(_size|_radius)$/.test(name) ? 'integer' : 'string',
      })),
    })) : [],
  };
}

export function collection(query: ShopQuery, result: { items: Shop[]; next: string | null }) {
  const manage = !!query.ownerId;
  const path = manage ? '/users/me/shops' : '/shops';
  const params = new URLSearchParams({ limit: String(query.limit), sort: query.sort });
  if (query.q) params.set('q', query.q);
  if (query.status) params.set('status', query.status);
  const links = pageLinks(path, query, params, result.next);
  return {
    data: result.items.map(item => shopResponse(item, manage)), links,
    actions: manage ? [createAction] : [],
    page: { limit: query.limit, next_cursor: result.next },
  };
}
