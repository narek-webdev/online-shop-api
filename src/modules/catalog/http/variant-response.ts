import { link } from '../../../shared/http/representation.js';
import type { Variant } from '../domain/variant.js';
import { mergePatch } from './catalog-response.js';

const fields = (required: boolean) => [
  { name: 'sku', type: 'string', required }, { name: 'attributes', type: 'object', required },
  { name: 'price', type: 'integer', required }, { name: 'qty', type: 'integer', required },
];
const headers = [{ name: 'If-Match', required: true }];

export function createVariantAction(productId: string) {
  return {
    rel: 'create-variant', href: '/api/v1/products/' + productId + '/variants', method: 'POST',
    content_type: 'application/json', fields: fields(true), headers: [],
  };
}

export function variantResponse(variant: Variant, manage: boolean) {
  const path = '/variants/' + variant.id;
  const href = '/api/v1' + path;
  const suffix = manage ? '?view=manage' : '';
  return {
    data: {
      id: variant.id, product_id: variant.productId, created_at: variant.createdAt, updated_at: variant.updatedAt,
      attributes: variant.attributes, price: variant.price,
      is_available: variant.published && !variant.archived && variant.qty > 0,
      ...(manage && { sku: variant.sku, qty: variant.qty }),
    },
    links: [link('self', path + suffix), link('product', '/products/' + variant.productId + suffix)],
    actions: manage && variant.writable ? [
      { rel: 'update', href, method: 'PATCH', content_type: mergePatch, fields: fields(false), headers },
      { rel: 'archive', href, method: 'DELETE', content_type: null, fields: [], headers },
    ] : [],
  };
}
