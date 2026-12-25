import type { RequestHandler } from 'express';
import { entityTag, sendRepresentation } from '../../../shared/http/representation.js';
import type { ArchiveShop } from '../application/archive-shop.js';
import type { CreateShop } from '../application/create-shop.js';
import type { GetShop } from '../application/get-shop.js';
import type { ListShops } from '../application/list-shops.js';
import type { UpdateShop } from '../application/update-shop.js';
import type { Shop } from '../domain/shop.js';
import { createInput, updateInput } from './shop-input.js';
import { collection, shopResponse } from './shop-response.js';

function matches(expected: string) {
  return (shop: Shop) => entityTag(shopResponse(shop, true)) === expected;
}

export class ShopController {
  constructor(
    private readonly listShops: ListShops,
    private readonly getShop: GetShop,
    private readonly createShop: CreateShop,
    private readonly updateShop: UpdateShop,
    private readonly archiveShop: ArchiveShop,
  ) {}

  list: RequestHandler = async (_req, res) => {
    const query = res.locals.shopQuery;
    sendRepresentation(res, collection(query, await this.listShops.execute(query)));
  };

  get: RequestHandler = async (_req, res) => {
    const { shopId, ownerId } = res.locals;
    sendRepresentation(res, shopResponse(await this.getShop.execute(shopId, ownerId), !!ownerId));
  };

  create: RequestHandler = async (req, res) => {
    const shop = await this.createShop.execute(res.locals.ownerId, createInput.parse(req.body));
    res.status(201).location('/api/v1/shops/' + shop.id + '?view=manage');
    sendRepresentation(res, shopResponse(shop, true));
  };

  update: RequestHandler = async (req, res) => {
    const { shopId, ownerId } = res.locals;
    const shop = await this.updateShop.execute(shopId, ownerId, matches(res.locals.expected), updateInput.parse(req.body));
    sendRepresentation(res, shopResponse(shop, true));
  };

  archive: RequestHandler = async (_req, res) => {
    const { shopId, ownerId } = res.locals;
    await this.archiveShop.execute(shopId, ownerId, matches(res.locals.expected));
    res.status(204).end();
  };
}
