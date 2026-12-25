import { pageFields, uuid } from '../../../shared/http/request.js';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import { invalidQuery, problem } from '../../../shared/http/problem.js';
import { sendRepresentation } from '../../../shared/http/representation.js';
import type { AddCartItem } from '../application/add-cart-item.js';
import type { DeleteCartItem } from '../application/delete-cart-item.js';
import type { GetCart } from '../application/get-cart.js';
import type { GetCartItem } from '../application/get-cart-item.js';
import type { ListCartItems } from '../application/list-cart-items.js';
import type { UpdateCartItem } from '../application/update-cart-item.js';
import { CartOverflow, UnavailableItem, type CartItem } from '../domain/cart.js';
import { cartResponse, collection, itemResponse, itemTag, itemsPath } from './cart-response.js';

const patch = z.strictObject({ qty: z.number().int().min(1).max(999) });
const create = patch.extend({ variant_id: uuid });
const listing = z.strictObject({
  ...pageFields,
  sort: z.enum(['created_at', '-created_at']).default('created_at'),
});

function matches(expected: string) {
  return (item: CartItem) => itemTag(item) === expected;
}

export class CartController {
  constructor(
    private readonly getCart: GetCart,
    private readonly listItems: ListCartItems,
    private readonly getItem: GetCartItem,
    private readonly addItem: AddCartItem,
    private readonly updateItem: UpdateCartItem,
    private readonly deleteItem: DeleteCartItem,
  ) {}

  get: RequestHandler = async (_req, res) => {
    sendRepresentation(res, cartResponse(await this.getCart.execute(res.locals.ownerId)));
  };

  list: RequestHandler = async (req, res) => {
    const query = listing.safeParse(req.query);
    if (!query.success) return invalidQuery(res, query.error);
    const { items, next } = await this.listItems.execute(res.locals.ownerId, query.data);
    sendRepresentation(res, collection(query.data, items, next));
  };

  item: RequestHandler = async (_req, res) => {
    const item = await this.getItem.execute(res.locals.ownerId, res.locals.itemId);
    res.set('ETag', itemTag(item));
    sendRepresentation(res, itemResponse(item));
  };

  add: RequestHandler = async (req, res) => {
    const { variant_id, qty } = create.parse(req.body);
    const result = await this.addItem.execute(res.locals.ownerId, res.locals.key, { variantId: variant_id, qty });
    if ('conflict' in result) {
      if (result.conflict === 'unavailable') throw new UnavailableItem();
      if (result.conflict === 'overflow') throw new CartOverflow();
      return problem(res, 409, 'duplicate-item', 'This variant is already in the cart. Update its quantity instead.');
    }
    res.status(201).location('/api/v1' + itemsPath + '/' + result.item.id);
    sendRepresentation(res, itemResponse(result.item));
  };

  update: RequestHandler = async (req, res) => {
    const { ownerId, itemId, expected } = res.locals;
    const item = await this.updateItem.execute(ownerId, itemId, matches(expected), patch.parse(req.body).qty);
    sendRepresentation(res, itemResponse(item));
  };

  remove: RequestHandler = async (_req, res) => {
    const { ownerId, itemId, expected } = res.locals;
    await this.deleteItem.execute(ownerId, itemId, matches(expected));
    res.status(204).end();
  };
}
