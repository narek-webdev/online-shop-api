import { z } from 'zod';

const text = z.string().regex(/^[^\x00]*$/);
const image = z.url({ protocol: /^https$/ }).startsWith('https://');
const fields = z.strictObject({
  title: text.trim().min(1).max(120),
  slug: z.string().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: text.max(2000),
  images: z.array(image).max(10).refine(items => new Set(items).size === items.length, 'Each image URL must be unique.'),
});
export const variantInput = z.strictObject({
  sku: text.trim().min(1).max(80),
  attributes: z.record(text.min(1).max(80), text.min(1).max(120)).refine(value => Object.keys(value).length <= 20, 'Use at most 20 attributes.'),
  price: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  qty: z.number().int().min(0).max(999999),
});

export const variantPatch = variantInput.partial().refine(value => Object.keys(value).length > 0);

export const createProduct = fields.extend({
  images: fields.shape.images.default([]),
  description: fields.shape.description.default(''),
  initial_variant: variantInput,
}).transform(({ initial_variant, ...details }) => ({ ...details, initialVariant: initial_variant }));

export const patchProduct = fields.extend({ status: z.enum(['draft', 'active']) })
  .partial().refine(value => Object.keys(value).length > 0);
