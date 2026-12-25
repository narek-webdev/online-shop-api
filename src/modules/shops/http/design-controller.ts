import type { RequestHandler } from 'express';
import { entityTag, sendRepresentation } from '../../../shared/http/representation.js';
import type { GetDesign } from '../application/get-design.js';
import type { ReplaceDesign } from '../application/replace-design.js';
import type { UpdateDesign } from '../application/update-design.js';
import type { Design } from '../domain/shop.js';
import { designInput, designPatch, toDesign } from './shop-input.js';
import { designResponse } from './shop-response.js';

function matches(expected: string) {
  return (design: Design) => entityTag(designResponse(design, true)) === expected;
}

export class DesignController {
  constructor(
    private readonly getDesign: GetDesign,
    private readonly replaceDesign: ReplaceDesign,
    private readonly updateDesign: UpdateDesign,
  ) {}

  get: RequestHandler = async (_req, res) => {
    const { shopId, ownerId } = res.locals;
    sendRepresentation(res, designResponse(await this.getDesign.execute(shopId, ownerId), !!ownerId));
  };

  replace: RequestHandler = async (req, res) => {
    const { shopId, ownerId } = res.locals;
    const fields = toDesign(designInput.parse(req.body));
    sendRepresentation(res, designResponse(await this.replaceDesign.execute(shopId, ownerId, matches(res.locals.expected), fields), true));
  };

  update: RequestHandler = async (req, res) => {
    const { shopId, ownerId } = res.locals;
    const fields = toDesign(designPatch.parse(req.body));
    sendRepresentation(res, designResponse(await this.updateDesign.execute(shopId, ownerId, matches(res.locals.expected), fields), true));
  };
}
