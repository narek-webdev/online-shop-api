import { Router, type ErrorRequestHandler, type RequestHandler } from 'express';
import { bearer, unauthorized } from '../../../shared/http/bearer.js';
import { invalidQuery, problem, validationProblem } from '../../../shared/http/problem.js';
import {
  allowedMethods, authenticateUser, body, noBody, noFilters, parseId, parseShopId, managementVersion as version,
} from '../../../shared/http/request.js';
import type { GetCurrentUser } from '../../identity/application/get-current-user.js';
import {
  ArchivedCatalog, CatalogForbidden, CatalogUnavailable, CategoryInUse, CategorySlugConflict,
  ShopMismatch, StaleCategory,
} from '../domain/category.js';
import { ArchivedProduct, MissingVariant, ProductConflict, StaleProduct } from '../domain/product.js';
import { ArchivedVariant, LastVariant, StaleVariant, TooManyAttributes, VariantConflict } from '../domain/variant.js';
import type { VariantController } from './variant-controller.js';
import type { ProductController } from './product-controller.js';
import type { CategoryController } from './category-controller.js';
import { categoryQuery, productQuery, publicProducts, shopProducts, variantQuery, viewQuery } from './catalog-input.js';
import { mergePatch } from './catalog-response.js';

const errors: ErrorRequestHandler = (error, _req, res, next) => {
  if (error instanceof CatalogUnavailable) return problem(res, 404, 'catalog-not-found', 'Catalog resource unavailable.');
  if (error instanceof CatalogForbidden) return problem(res, 403, 'forbidden', 'Only the shop owner can manage this catalog.');
  if (error instanceof ArchivedCatalog) return problem(res, 409, 'archived-shop', 'Archived shops cannot be edited.');
  if (error instanceof CategorySlugConflict) return problem(res, 409, 'slug-conflict', 'This category slug is unavailable.');
  if (error instanceof CategoryInUse) return problem(res, 409, 'category-in-use', 'Detach all products first.');
  if (error instanceof ShopMismatch) return problem(res, 409, 'shop-mismatch', 'Both resources must belong to the same shop.');
  if (error instanceof ProductConflict) return problem(res, 409, 'product-conflict', 'This product slug or SKU is unavailable.');
  if (error instanceof ArchivedProduct) return problem(res, 409, 'archived-product', 'Archived products cannot be edited.');
  if (error instanceof MissingVariant) return problem(res, 409, 'missing-variant', 'An active product needs a variant.');
  if (error instanceof VariantConflict) return problem(res, 409, 'variant-conflict', 'This SKU or attribute combination is unavailable.');
  if (error instanceof ArchivedVariant) return problem(res, 409, 'archived-variant', 'Archived variants cannot be edited.');
  if (error instanceof LastVariant) return problem(res, 409, 'last-variant', 'An active product needs at least one variant.');
  if (error instanceof TooManyAttributes) return validationProblem(res, [{ pointer: '/attributes', code: 'too-many', message: 'Use at most 20 attributes after merging.' }]);
  if (error instanceof StaleCategory || error instanceof StaleProduct || error instanceof StaleVariant) return problem(res, 412, 'stale-version', 'Reload the management view and use its ETag.');
  next(error);
};

export function catalogRoutes(
  categories: CategoryController, items: ProductController, variants: VariantController,
  identity: GetCurrentUser, limit: () => RequestHandler,
) {
  const router = Router();
  router.param('shopId', parseShopId);
  router.param('categoryId', parseId);
  router.param('productId', parseId);
  router.param('variantId', parseId);
  const authenticate = authenticateUser(identity);
  const read = (schema: typeof viewQuery | typeof categoryQuery | typeof productQuery | typeof publicProducts | typeof shopProducts | typeof variantQuery): RequestHandler =>
    async (req, res, next) => {
      const parsed = schema.safeParse(req.query);
      if (!parsed.success) return invalidQuery(res, parsed.error);
      const { view, ...filters } = parsed.data;
      const token = bearer(req.get('Authorization'));
      const viewer = token ? await identity.execute(token) : null;
      if (view && !viewer) return unauthorized(res);
      if (!req.get('Authorization')) res.set('Cache-Control', 'public, max-age=60');
      res.locals.query = { ...filters, viewerId: viewer?.id, ownerId: view ? viewer?.id : undefined };
      next();
    };
  const shopItems = '/shops/:shopId/products';
  const item = '/products/:productId';
  router.get('/products', read(publicProducts), items.list);
  router.get(shopItems, read(shopProducts), items.list);
  router.post(shopItems, limit(), authenticate, noFilters, body('application/json'), items.create);
  router.get(item, read(viewQuery), items.get);
  router.patch(item, limit(), authenticate, noFilters, version, body(mergePatch), items.update);
  router.delete(item, limit(), authenticate, noFilters, version, items.archive);

  const variantList = item + '/variants';
  const variant = '/variants/:variantId';
  router.get(variantList, read(variantQuery), variants.list);
  router.post(variantList, limit(), authenticate, noFilters, body('application/json'), variants.create);
  router.get(variant, read(viewQuery), variants.get);
  router.patch(variant, limit(), authenticate, noFilters, version, body(mergePatch), variants.update);
  router.delete(variant, limit(), authenticate, noFilters, version, variants.archive);

  const shop = '/shops/:shopId/categories';
  const category = '/categories/:categoryId';
  const products = category + '/products';
  const product = '/products/:productId/categories';
  const membership = product + '/:categoryId';
  router.get(shop, read(categoryQuery), categories.list);
  router.post(shop, limit(), authenticate, noFilters, body('application/json'), categories.create);
  router.get(category, read(viewQuery), categories.get);
  router.patch(category, limit(), authenticate, noFilters, version, body(mergePatch), categories.update);
  router.delete(category, limit(), authenticate, noFilters, version, categories.remove);
  router.get(products, read(productQuery), categories.products);
  router.get(product, read(categoryQuery), categories.list);
  router.put(membership, limit(), authenticate, noFilters, noBody, categories.attach);
  router.delete(membership, limit(), authenticate, noFilters, categories.detach);
  allowedMethods(router, [
    ['/products', 'GET, HEAD'], [shopItems, 'GET, HEAD, POST'], [item, 'GET, HEAD, PATCH, DELETE'],
    [variantList, 'GET, HEAD, POST'], [variant, 'GET, HEAD, PATCH, DELETE'],
    [shop, 'GET, HEAD, POST'], [category, 'GET, HEAD, PATCH, DELETE'], [products, 'GET, HEAD'],
    [product, 'GET, HEAD'], [membership, 'PUT, DELETE'],
  ]);
  router.use(errors);
  return router;
}
