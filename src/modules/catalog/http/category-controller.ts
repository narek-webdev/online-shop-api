import type { RequestHandler } from 'express';
import { entityTag, sendRepresentation } from '../../../shared/http/representation.js';
import type { AttachCategory } from '../application/attach-category.js';
import type { CreateCategory } from '../application/create-category.js';
import type { DeleteCategory } from '../application/delete-category.js';
import type { DetachCategory } from '../application/detach-category.js';
import type { GetCategory } from '../application/get-category.js';
import type { ListCategories } from '../application/list-categories.js';
import type { ListCategoryProducts } from '../application/list-category-products.js';
import type { UpdateCategory } from '../application/update-category.js';
import type { Category } from '../domain/category.js';
import { createInput, patchInput } from './catalog-input.js';
import { categoryResponse, createAction, pagination, productResponse } from './catalog-response.js';

function matches(expected: string) {
  return (category: Category) => entityTag(categoryResponse(category, true, true)) === expected;
}

export class CategoryController {
  constructor(
    private readonly createCategory: CreateCategory,
    private readonly getCategory: GetCategory,
    private readonly listCategories: ListCategories,
    private readonly updateCategory: UpdateCategory,
    private readonly deleteCategory: DeleteCategory,
    private readonly listProducts: ListCategoryProducts,
    private readonly attachCategory: AttachCategory,
    private readonly detachCategory: DetachCategory,
  ) {}

  create: RequestHandler = async (req, res) => {
    const { shopId, ownerId } = res.locals;
    const category = await this.createCategory.execute(shopId, ownerId, createInput.parse(req.body));
    res.status(201).location('/api/v1/categories/' + category.id + '?view=manage');
    sendRepresentation(res, categoryResponse(category, true, true));
  };

  get: RequestHandler = async (_req, res) => {
    const { categoryId, query } = res.locals;
    const { category, writable } = await this.getCategory.execute(categoryId, query.ownerId);
    sendRepresentation(res, categoryResponse(category, !!query.ownerId, writable));
  };

  list: RequestHandler = async (_req, res) => {
    const { shopId, productId, query } = res.locals;
    const source = shopId ? { shopId } : { productId };
    const path = (shopId ? '/shops/' + shopId : '/products/' + productId) + '/categories';
    const { items, next, writable } = await this.listCategories.execute(source, query);
    sendRepresentation(res, {
      data: items.map(item => categoryResponse(item, !!query.ownerId, writable)),
      ...pagination(path, query, next), actions: shopId && writable ? [createAction(shopId)] : [],
    });
  };

  products: RequestHandler = async (_req, res) => {
    const { categoryId, query } = res.locals;
    const { items, next } = await this.listProducts.execute(categoryId, query);
    sendRepresentation(res, {
      data: items.map(item => productResponse(item, !!query.ownerId)),
      ...pagination('/categories/' + categoryId + '/products', query, next), actions: [],
    });
  };

  update: RequestHandler = async (req, res) => {
    const { categoryId, ownerId, expected } = res.locals;
    const updated = await this.updateCategory.execute(categoryId, ownerId, matches(expected), patchInput.parse(req.body));
    sendRepresentation(res, categoryResponse(updated, true, true));
  };

  remove: RequestHandler = async (_req, res) => {
    const { categoryId, ownerId, expected } = res.locals;
    await this.deleteCategory.execute(categoryId, ownerId, matches(expected));
    res.status(204).end();
  };

  attach: RequestHandler = async (_req, res) => {
    const { productId, categoryId, ownerId } = res.locals;
    await this.attachCategory.execute(productId, categoryId, ownerId);
    res.status(204).end();
  };

  detach: RequestHandler = async (_req, res) => {
    const { productId, categoryId, ownerId } = res.locals;
    await this.detachCategory.execute(productId, categoryId, ownerId);
    res.status(204).end();
  };
}
