import { pageFields, uuid } from '../../../shared/http/request.js';
import { z } from 'zod';

const text = z.string().regex(/^[^\x00]*$/);
const fields = z.strictObject({
  name: text.trim().min(1).max(120),
  slug: z.string().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: text.max(2000),
});
export const createInput = fields.extend({ description: fields.shape.description.default('') });
export const patchInput = fields.partial().refine(value => Object.keys(value).length > 0);

export const viewQuery = z.strictObject({ view: z.literal('manage').optional() });
const listing = viewQuery.extend({
  q: text.trim().min(1).max(120).optional(),
  ...pageFields,
});
export const categoryQuery = listing.extend({
  sort: z.enum(['created_at', '-created_at', 'name', '-name']).default('-created_at'),
});
export const variantQuery = listing.omit({ q: true }).extend({
  sort: z.enum(['created_at', '-created_at']).default('-created_at'),
  is_available: z.enum(['true', 'false']).transform(value => value === 'true').optional(),
}).transform(({ is_available, ...query }) => ({ ...query, isAvailable: is_available }));

const cents = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().nonnegative());
const products = listing.extend({
  sort: z.enum(['created_at', '-created_at', 'title', '-title', 'min_price', '-min_price']).default('-created_at'),
  category_id: z.union([uuid.transform(id => [id]), z.array(uuid).min(1).max(50)])
    .refine(ids => new Set(ids).size === ids.length, 'Supply distinct category UUIDs.').optional(),
  min_price: cents.optional(),
  max_price: cents.optional(),
  is_available: z.enum(['true', 'false']).transform(value => value === 'true').optional(),
});
function mapFilters({ category_id, min_price, max_price, is_available, ...query }: z.infer<typeof products>) {
  return { ...query, categoryIds: category_id, minPrice: min_price, maxPrice: max_price, isAvailable: is_available };
}
const priceRange = (q: z.infer<typeof products>) =>
  q.min_price === undefined || q.max_price === undefined || q.min_price <= q.max_price;

export const productQuery = products.refine(priceRange, { path: ['max_price'], message: 'max_price must be greater than or equal to min_price.' }).transform(mapFilters);
export const shopProducts = products.extend({ status: z.enum(['draft', 'active', 'archived']).optional() })
  .refine(priceRange, { path: ['max_price'], message: 'max_price must be greater than or equal to min_price.' }).refine(q => !q.status || q.view === 'manage', { path: ['status'], message: 'Use status only with view=manage.' })
  .transform(({ status, ...q }) => ({ ...mapFilters(q), status }));
export const publicProducts = products.omit({ view: true }).extend({ shop_id: uuid.optional() })
  .refine(priceRange, { path: ['max_price'], message: 'max_price must be greater than or equal to min_price.' }).transform(({ shop_id, ...q }) => ({ ...mapFilters(q), shopId: shop_id }));
