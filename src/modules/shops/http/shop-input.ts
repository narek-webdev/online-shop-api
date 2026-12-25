import { pageFields } from '../../../shared/http/request.js';
import { z } from 'zod';
import type { DesignFields } from '../domain/shop.js';

const text = z.string().regex(/^[^\x00]*$/);
export const viewQuery = z.strictObject({ view: z.literal('manage').optional() });
const page = {
  ...pageFields,
  sort: z.enum(['created_at', '-created_at', 'title', '-title']).default('-created_at'),
};
export const publicQuery = z.strictObject({ ...page, q: text.trim().min(1).max(120).optional() });
export const ownerQuery = z.strictObject({ ...page, status: z.enum(['active', 'inactive', 'archived']).optional() });

export const createInput = z.strictObject({
  title: text.trim().min(1).max(120),
  description: text.max(2000).optional(),
  slug: z.string().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});
const nonempty = (fields: object) => Object.keys(fields).length > 0;
export const updateInput = createInput.extend({ status: z.enum(['active', 'inactive']) }).partial().refine(nonempty);

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const radius = z.number().int().min(0).max(64);
export const designInput = z.strictObject({
  theme_type: z.enum(['light', 'dark']),
  font_family: text.trim().min(1).max(100),
  font_size: z.number().int().min(8).max(72),
  primary_color: color,
  background_color: color,
  text_color: color,
  button_color: color,
  button_text_color: color,
  button_border_radius: radius,
  card_background_color: color,
  card_border_radius: radius,
});
export const designPatch = designInput.partial().refine(nonempty);

type Input = z.infer<typeof designInput>;
export function toDesign(input: Input): DesignFields;
export function toDesign(input: Partial<Input>): Partial<DesignFields>;
export function toDesign(input: Partial<Input>) {
  return {
    themeType: input.theme_type, fontFamily: input.font_family, fontSize: input.font_size,
    primaryColor: input.primary_color, backgroundColor: input.background_color, textColor: input.text_color,
    buttonColor: input.button_color, buttonTextColor: input.button_text_color,
    buttonBorderRadius: input.button_border_radius, cardBackgroundColor: input.card_background_color,
    cardBorderRadius: input.card_border_radius,
  };
}
