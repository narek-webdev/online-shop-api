import type { RequestHandler } from 'express';
import { entityTag, sendRepresentation } from '../../../shared/http/representation.js';
import type { ArchiveVariant } from '../application/archive-variant.js';
import type { CreateVariant } from '../application/create-variant.js';
import type { GetVariant } from '../application/get-variant.js';
import type { ListVariants } from '../application/list-variants.js';
import type { UpdateVariant } from '../application/update-variant.js';
import type { Variant } from '../domain/variant.js';
import { pagination } from './catalog-response.js';
import { variantInput, variantPatch } from './product-input.js';
import { createVariantAction, variantResponse } from './variant-response.js';

function matches(expected: string) {
  return (current: Variant) => entityTag(variantResponse(current, true)) === expected;
}

export class VariantController {
  constructor(
    private readonly createVariant: CreateVariant,
    private readonly listVariants: ListVariants,
    private readonly getVariant: GetVariant,
    private readonly updateVariant: UpdateVariant,
    private readonly archiveVariant: ArchiveVariant,
  ) {}

  create: RequestHandler = async (req, res) => {
    const { productId, ownerId } = res.locals;
    const variant = await this.createVariant.execute(productId, ownerId, variantInput.parse(req.body));
    res.status(201).location('/api/v1/variants/' + variant.id + '?view=manage');
    sendRepresentation(res, variantResponse(variant, true));
  };

  list: RequestHandler = async (_req, res) => {
    const { productId, query } = res.locals;
    const { items, next, writable } = await this.listVariants.execute(productId, query);
    sendRepresentation(res, {
      data: items.map(item => variantResponse(item, !!query.ownerId)),
      ...pagination('/products/' + productId + '/variants', query, next),
      actions: writable ? [createVariantAction(productId)] : [],
    });
  };

  get: RequestHandler = async (_req, res) => {
    const { variantId, query } = res.locals;
    const variant = await this.getVariant.execute(variantId, query.ownerId);
    sendRepresentation(res, variantResponse(variant, !!query.ownerId));
  };

  update: RequestHandler = async (req, res) => {
    const { variantId, ownerId, expected } = res.locals;
    const variant = await this.updateVariant.execute(variantId, ownerId, matches(expected), variantPatch.parse(req.body));
    sendRepresentation(res, variantResponse(variant, true));
  };

  archive: RequestHandler = async (_req, res) => {
    const { variantId, ownerId, expected } = res.locals;
    await this.archiveVariant.execute(variantId, ownerId, matches(expected));
    res.status(204).end();
  };
}
