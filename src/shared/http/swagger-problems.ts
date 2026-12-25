import { problemBody } from './problem.js';
import type { FieldError } from './validation.js';

type Example = [code: string, detail: string, errors?: FieldError[]];
type Operation = {
  operationId: string;
  parameters?: { $ref?: string }[];
  requestBody?: unknown;
  responses: Record<string, { $ref?: string; content?: object; headers?: object }>;
};
type ErrorResponse = {
  headers: Record<string, object>;
  content: { 'application/problem+json': { example: { code: string; detail: string } } };
};

const conflicts: Record<string, Example> = {
  postUsersMeCartItems: ['duplicate-item', 'This variant is already in the cart. Update its quantity instead.'],
  patchUsersMeCartItemsItemId: ['unavailable-item', 'The requested quantity is unavailable.'],
  getUsersMeCart: ['amount-overflow', 'The cart amount exceeds the supported range.'],
  getUsersMeCartItems: ['amount-overflow', 'The cart amount exceeds the supported range.'],
  getUsersMeCartItemsItemId: ['amount-overflow', 'The cart amount exceeds the supported range.'],
  postOrders: ['stale-cart', 'Reload the cart and review current prices and availability.'],
  patchShopOrdersShopOrderId: ['invalid-fulfillment', 'Complete payment before advancing fulfillment.'],
  postOrdersOrderIdPayments: ['insufficient-stock', 'Ordered items are unavailable or out of stock.'],
  postUsers: ['registration-conflict', 'Unable to register with these details.'],
  patchUsersMe: ['email-conflict', 'This email is unavailable.'],
  deleteUsersMe: ['active-shop', 'Deactivate your active shops before closing your account.'],
  postProductsProductIdVariants: ['variant-conflict', 'This SKU or attribute combination is unavailable.'],
  patchVariantsVariantId: ['variant-conflict', 'This SKU or attribute combination is unavailable.'],
  deleteVariantsVariantId: ['last-variant', 'An active product needs at least one variant.'],
  postShopsShopIdProducts: ['product-conflict', 'This product slug or SKU is unavailable.'],
  patchProductsProductId: ['product-conflict', 'This product slug or SKU is unavailable.'],
  deleteProductsProductId: ['archived-shop', 'Archived shops cannot be edited.'],
  postShopsShopIdCategories: ['slug-conflict', 'This category slug is unavailable.'],
  patchCategoriesCategoryId: ['slug-conflict', 'This category slug is unavailable.'],
  deleteCategoriesCategoryId: ['category-in-use', 'Detach all products first.'],
  putProductCategory: ['shop-mismatch', 'Both resources must belong to the same shop.'],
  deleteProductCategory: ['shop-mismatch', 'Both resources must belong to the same shop.'],
  postShops: ['slug-conflict', 'This shop slug is unavailable.'],
  patchShopsShopId: ['archived-shop', 'Archived shops cannot be edited.'],
  deleteShopsShopId: ['outstanding-order', 'Resolve outstanding sales first.'],
};

const invalidFields: Record<string, [string, string, string]> = {
  postUsers: ['/password', 'too-small', 'Use at least 12 characters.'],
  postAuthTokens: ['/grant_type', 'invalid-union', 'Use credentials or refresh_token.'],
  patchUsersMe: ['/email', 'invalid-format', 'Enter a valid email address.'],
  postShops: ['/slug', 'invalid-format', 'Use lowercase letters and digits separated by single hyphens.'],
  patchShopsShopId: ['/status', 'invalid-value', 'Choose one of active, inactive.'],
  putShopsShopIdDesign: ['/primary_color', 'invalid-format', 'Use a six-digit hex color such as #176B61.'],
  patchShopsShopIdDesign: ['/font_size', 'too-small', 'Use a value of at least 8.'],
  postShopsShopIdCategories: ['/slug', 'invalid-format', 'Use lowercase letters and digits separated by single hyphens.'],
  patchCategoriesCategoryId: ['/name', 'too-small', 'Use at least 1 character.'],
  postShopsShopIdProducts: ['/initial_variant/price', 'too-small', 'Use a value of at least 0.'],
  patchProductsProductId: ['/status', 'invalid-value', 'Choose one of draft, active.'],
  postProductsProductIdVariants: ['/sku', 'required', 'This field is required.'],
  patchVariantsVariantId: ['/qty', 'too-small', 'Use a value of at least 0.'],
  postUsersMeCartItems: ['/variant_id', 'invalid-format', 'Enter a valid UUID.'],
  patchUsersMeCartItemsItemId: ['/qty', 'too-small', 'Use a value of at least 1.'],
  postOrders: ['/item_ids', 'too-small', 'Supply at least 1 item.'],
  patchShopOrdersShopOrderId: ['/status', 'invalid-value', 'Choose one of confirmed, processing, shipped, delivered.'],
};

function fieldExample(pointer: string, code: string, message: string): Example {
  return [pointer.startsWith('/query/') ? 'invalid-query' : 'validation-error',
    pointer + ' — ' + message, [{ pointer, code, message }]];
}

function badRequests(path: string, op: Operation): Example[] {
  const cases: Example[] = [];
  const has = (name: string) => op.parameters?.some(p => p.$ref?.endsWith('/' + name));
  if (op.operationId === 'postAuthTokens') cases.push(['invalid-grant', 'Invalid credentials or refresh token.']);
  if (has('IfNoneMatch')) cases.push(['invalid-if-none-match', 'Omit If-None-Match or send a quoted ETag, a list of ETags or * (maximum 300 characters).']);
  if (has('IfMatch')) cases.push(['invalid-if-match', 'Supply one strong ETag in double quotes, exactly as returned by GET.']);
  if (has('IdempotencyKey')) cases.push(['invalid-key', 'Supply one Idempotency-Key of 1 to 128 characters.']);
  for (const [, name] of path.matchAll(/\{(\w+)\}/g)) {
    cases.push(name === 'shopId' && !path.endsWith('/orders') ? ['invalid-shop-id', 'Expected a shop UUID.']
      : ['invalid-id', 'Expected a UUID for ' + name + '.']);
  }
  if (has('Limit')) {
    cases.push(fieldExample('/query/limit', 'too-big', 'Use an integer from 1 to 100.'),
      ['invalid-cursor', 'Restart this listing without a cursor.']);
  } else {
    cases.push(fieldExample('/query/extra', 'unknown-field', 'Remove this unsupported query parameter.'));
  }
  if (op.requestBody) {
    cases.push(['missing-body', 'Supply a JSON request body.'],
      ['invalid-json', 'Send valid JSON with double-quoted keys and no trailing commas.']);
  } else cases.push(['unexpected-body', 'Send this request without a body.']);
  return cases;
}

function conflictExamples(id: string, catalog: boolean): Example[] {
  const cases: Example[] = [];
  if (conflicts[id]) cases.push(conflicts[id]);
  if (catalog && !id.startsWith('get') && id !== 'deleteProductsProductId') {
    cases.push(['archived-shop', 'Archived shops cannot be edited.']);
  }
  if (['patchProductsProductId', 'postProductsProductIdVariants', 'patchVariantsVariantId', 'deleteVariantsVariantId'].includes(id)) {
    cases.push(['archived-product', 'Archived products cannot be edited.']);
  }
  if (id === 'patchVariantsVariantId') cases.push(['archived-variant', 'Archived variants cannot be edited.']);
  if (['postUsersMeCartItems', 'patchUsersMeCartItemsItemId'].includes(id)) {
    cases.push(['amount-overflow', 'The cart amount exceeds the supported range.']);
  }
  if (id === 'postOrders') cases.push(['invalid-selection', 'Select items from your current cart.'],
    ['unavailable', 'One or more selected items are unavailable.'], ['overflow', 'The order exceeds the supported amount.']);
  if (id === 'postOrdersOrderIdPayments') cases.push(['already-paid', 'This order is already paid.']);
  if (id === 'postUsersMeCartItems') cases.push(['unavailable-item', 'The requested quantity is unavailable.']);
  if (['postOrders', 'postOrdersOrderIdPayments', 'postUsersMeCartItems'].includes(id)) {
    cases.push(['key-conflict', 'Use a new key for a different request.'],
      [id === 'postUsersMeCartItems' ? 'addition-pending' : 'request-pending', 'Retry the same request after one second.']);
  }
  if (id === 'deleteUsersMe') cases.push(['outstanding-order', 'Resolve outstanding purchases or sales first.']);
  if (id === 'patchShopsShopId') cases.push(['slug-conflict', 'This shop slug is unavailable.']);
  if (id === 'patchProductsProductId') cases.push(['missing-variant', 'An active product needs a variant.']);
  if (id === 'patchShopOrdersShopOrderId') cases.push(['invalid-fulfillment', 'The next fulfillment status must be shipped.'],
    ['invalid-fulfillment', 'This shop order has already been delivered.']);
  return cases;
}

export function documentProblems(path: string, methods: string[], op: Operation, responses: Record<string, ErrorResponse>) {
  const id = op.operationId;
  const cart = path.startsWith('/users/me/cart');
  const catalog = /\/(categories|products|variants)/.test(path);
  const purchase = /\/(orders|shop-orders|payments)/.test(path);
  const profile = path === '/users/me';
  const allowed = ['get', 'head', 'post', 'put', 'patch', 'delete']
    .filter(m => methods.includes(m === 'head' ? 'get' : m)).join(', ').toUpperCase();
  const fields = invalidFields[id];
  const examples: Record<number, Example[]> = {
    400: badRequests(path, op),
    404: [purchase ? ['not-found', 'Resource unavailable.']
      : cart ? ['cart-not-found', 'Cart or item unavailable.']
      : catalog ? ['catalog-not-found', 'Catalog resource unavailable.'] : ['shop-not-found', 'Shop unavailable.']],
    405: [['method-not-allowed', 'Use ' + allowed + '.']],
    409: conflictExamples(id, catalog),
    412: [purchase ? ['stale-shop-order', 'Reload the shop order for its current ETag.']
      : cart ? ['stale-item', 'Reload the cart item and use its current ETag.']
      : profile ? ['stale-profile', 'Reload your profile before making changes.']
      : ['stale-version', 'Reload the management view and use its ETag.']],
    415: [['unsupported-content', id.startsWith('patch') ? 'Expected application/merge-patch+json.' : 'Expected application/json.']],
    422: fields ? [fieldExample(...fields)] : [],
    428: [['precondition-required', purchase ? 'Supply the shop order ETag in If-Match.'
      : cart ? 'Supply the cart item ETag in If-Match.'
      : profile ? 'Supply the ETag from GET /users/me in If-Match.'
      : 'Supply the quoted ETag from GET with view=manage.']],
  };
  const instance = '/api/v1' + path.replace(/\{\w+Id\}/g, '59f16047-f943-4ba2-8c98-a6cb436ab45d');
  for (const [key, response] of Object.entries(op.responses)) {
    const status = Number(key);
    const base = responses['Error' + status];
    if (!base || !response.$ref) continue;
    const fallback = base.content['application/problem+json'].example;
    const cases: Example[] = examples[status]?.length ? examples[status] : [[fallback.code, fallback.detail]];
    const values = cases.map(([code, detail, errors]) => problemBody(status, code, detail, instance, errors));
    const headers = { ...base.headers };
    if (status === 405) headers.Allow = { schema: { type: 'string' }, example: allowed };
    if (status === 503) headers['Retry-After'] = { schema: { type: 'string' }, example: '5' };
    if (status === 409 && cases.some(([code]) => code.endsWith('-pending'))) {
      headers['Retry-After'] = { description: 'Only when an identical request is pending.', schema: { type: 'string' }, example: '1' };
    }
    op.responses[key] = {
      ...base, headers,
      content: { 'application/problem+json': {
        schema: { $ref: '#/components/schemas/Problem' },
        ...(values.length === 1 ? { example: values[0] } : {
          examples: Object.fromEntries(values.map((value, index) => [value.code + '-' + index, {
            summary: value.detail, value,
          }])),
        }),
      } },
    };
  }
}
