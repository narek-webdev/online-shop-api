import type { RequestHandler } from 'express';
import { entityTag, sendRepresentation } from '../../../shared/http/representation.js';
import type { ArchiveProduct } from '../application/archive-product.js';
import type { CreateProduct } from '../application/create-product.js';
import type { GetProduct } from '../application/get-product.js';
import type { ListProducts } from '../application/list-products.js';
import type { UpdateProduct } from '../application/update-product.js';
import type { CatalogProduct } from '../domain/product.js';
import { createProduct, patchProduct } from './product-input.js';
import { createProductAction, pagination, productResponse } from './catalog-response.js';

function matches(expected: string) {
  return (current: CatalogProduct) => entityTag(productResponse(current, true)) === expected;
}

export class ProductController {
  constructor(
    private readonly createProductUseCase: CreateProduct,
    private readonly listProducts: ListProducts,
    private readonly getProduct: GetProduct,
    private readonly updateProduct: UpdateProduct,
    private readonly archiveProduct: ArchiveProduct,
  ) {}

  create: RequestHandler = async (req, res) => {
    const { shopId, ownerId } = res.locals;
    const product = await this.createProductUseCase.execute(shopId, ownerId, createProduct.parse(req.body));
    res.status(201).location('/api/v1/products/' + product.id + '?view=manage');
    sendRepresentation(res, productResponse(product, true));
  };

  list: RequestHandler = async (_req, res) => {
    const { query, shopId } = res.locals;
    const { items, next, writable } = await this.listProducts.execute(query, shopId);
    const path = shopId ? '/shops/' + shopId + '/products' : '/products';
    sendRepresentation(res, {
      data: items.map(product => productResponse(product, !!query.ownerId)),
      ...pagination(path, query, next), actions: writable ? [createProductAction(shopId)] : [],
    });
  };

  get: RequestHandler = async (_req, res) => {
    const { productId, query } = res.locals;
    const product = await this.getProduct.execute(productId, query.ownerId);
    sendRepresentation(res, productResponse(product, !!query.ownerId));
  };

  update: RequestHandler = async (req, res) => {
    const { productId, ownerId, expected } = res.locals;
    const product = await this.updateProduct.execute(productId, ownerId, matches(expected), patchProduct.parse(req.body));
    sendRepresentation(res, productResponse(product, true));
  };

  archive: RequestHandler = async (_req, res) => {
    const { productId, ownerId, expected } = res.locals;
    await this.archiveProduct.execute(productId, ownerId, matches(expected));
    res.status(204).end();
  };
}
