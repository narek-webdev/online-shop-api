import { SignedCursor } from './shared/infrastructure/signed-cursor.js';
import { PurchaseHistory } from './shared/infrastructure/purchase-history.js';
import { Checkout } from './modules/orders/application/checkout.js';
import { GetOrder } from './modules/orders/application/get-order.js';
import { ListOrders } from './modules/orders/application/list-orders.js';
import { ListOrderShops } from './modules/orders/application/list-order-shops.js';
import { ListShopSales } from './modules/orders/application/list-shop-sales.js';
import { ListOrderItems } from './modules/orders/application/list-order-items.js';
import { GetShopOrder } from './modules/orders/application/get-shop-order.js';
import { AdvanceFulfillment } from './modules/orders/application/advance-fulfillment.js';
import { OrderController } from './modules/orders/http/order-controller.js';
import { PrismaCheckout } from './modules/orders/infrastructure/prisma-checkout.js';
import { PrismaOrderRepository } from './modules/orders/infrastructure/prisma-order-repository.js';
import { PayOrder } from './modules/payments/application/pay-order.js';
import { GetPayment } from './modules/payments/application/get-payment.js';
import { ListPayments } from './modules/payments/application/list-payments.js';
import { PaymentController } from './modules/payments/http/payment-controller.js';
import { LocalPaymentSimulator } from './modules/payments/infrastructure/local-payment-simulator.js';
import { PrismaPaymentRepository } from './modules/payments/infrastructure/prisma-payment-repository.js';
import { CartDigest } from './modules/cart/infrastructure/cart-digest.js';
import { GetCart } from './modules/cart/application/get-cart.js';
import { ListCartItems } from './modules/cart/application/list-cart-items.js';
import { GetCartItem } from './modules/cart/application/get-cart-item.js';
import { AddCartItem } from './modules/cart/application/add-cart-item.js';
import { UpdateCartItem } from './modules/cart/application/update-cart-item.js';
import { DeleteCartItem } from './modules/cart/application/delete-cart-item.js';
import { CartController } from './modules/cart/http/cart-controller.js';
import { PrismaCartReader } from './modules/cart/infrastructure/prisma-cart-reader.js';
import { PrismaCartWriter } from './modules/cart/infrastructure/prisma-cart-writer.js';
import { ArchiveVariant } from './modules/catalog/application/archive-variant.js';
import { UpdateVariant } from './modules/catalog/application/update-variant.js';
import { GetVariant } from './modules/catalog/application/get-variant.js';
import { ListVariants } from './modules/catalog/application/list-variants.js';
import { CreateVariant } from './modules/catalog/application/create-variant.js';
import { VariantController } from './modules/catalog/http/variant-controller.js';
import { PrismaVariantRepository } from './modules/catalog/infrastructure/prisma-variant-repository.js';
import { PrismaProductRepository } from './modules/catalog/infrastructure/prisma-product-repository.js';
import { ProductController } from './modules/catalog/http/product-controller.js';
import { CreateProduct } from './modules/catalog/application/create-product.js';
import { ListProducts } from './modules/catalog/application/list-products.js';
import { GetProduct } from './modules/catalog/application/get-product.js';
import { UpdateProduct } from './modules/catalog/application/update-product.js';
import { ArchiveProduct } from './modules/catalog/application/archive-product.js';
import { PrismaCategoryReader } from './modules/catalog/infrastructure/prisma-category-reader.js';
import { DetachCategory } from './modules/catalog/application/detach-category.js';
import { AttachCategory } from './modules/catalog/application/attach-category.js';
import { DeleteCategory } from './modules/catalog/application/delete-category.js';
import { UpdateCategory } from './modules/catalog/application/update-category.js';
import { ListCategoryProducts } from './modules/catalog/application/list-category-products.js';
import { ListCategories } from './modules/catalog/application/list-categories.js';
import { GetCategory } from './modules/catalog/application/get-category.js';
import { CreateCategory } from './modules/catalog/application/create-category.js';
import { CategoryController } from './modules/catalog/http/category-controller.js';
import { PrismaCategoryRepository } from './modules/catalog/infrastructure/prisma-category-repository.js';
import { randomBytes } from 'node:crypto';
import { env } from './config/env.js';
import { CreateShop } from './modules/shops/application/create-shop.js';
import { ListShops } from './modules/shops/application/list-shops.js';
import { GetShop } from './modules/shops/application/get-shop.js';
import { UpdateShop } from './modules/shops/application/update-shop.js';
import { ArchiveShop } from './modules/shops/application/archive-shop.js';
import { GetDesign } from './modules/shops/application/get-design.js';
import { ReplaceDesign } from './modules/shops/application/replace-design.js';
import { UpdateDesign } from './modules/shops/application/update-design.js';
import { ShopController } from './modules/shops/http/shop-controller.js';
import { DesignController } from './modules/shops/http/design-controller.js';
import { PrismaShopRepository } from './modules/shops/infrastructure/prisma-shop-repository.js';
import { CloseAccount } from './modules/identity/application/close-account.js';
import { PrismaAccountCloser } from './modules/identity/infrastructure/prisma-account-closer.js';
import { UpdateProfile } from './modules/identity/application/update-profile.js';
import type { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
import { GetCurrentUser } from './modules/identity/application/get-current-user.js';
import { IssueTokens } from './modules/identity/application/issue-tokens.js';
import { RegisterUser } from './modules/identity/application/register-user.js';
import { RevokeSession } from './modules/identity/application/revoke-session.js';
import { SessionController } from './modules/identity/http/session-controller.js';
import { UserController } from './modules/identity/http/user-controller.js';
import { ArgonPasswordHasher } from './modules/identity/infrastructure/argon-password-hasher.js';
import { OpaqueTokens } from './modules/identity/infrastructure/opaque-tokens.js';
import { PrismaSessionRepository } from './modules/identity/infrastructure/prisma-session-repository.js';
import { PrismaUserRepository } from './modules/identity/infrastructure/prisma-user-repository.js';

export function bootstrap(prisma: PrismaClient) {
  const users = new PrismaUserRepository(prisma);
  const sessions = new PrismaSessionRepository(prisma);
  const passwords = new ArgonPasswordHasher();
  const tokens = new OpaqueTokens();
  const identity = new GetCurrentUser(sessions, tokens);
  const cursorKey = env.CURSOR_SECRET ? Buffer.from(env.CURSOR_SECRET) : randomBytes(32);
  const cursors = new SignedCursor(cursorKey);
  const shops = new PrismaShopRepository(prisma, cursors);
  const updateDesign = new UpdateDesign(shops);
  const categories = new PrismaCategoryRepository(prisma);
  const categoryReader = new PrismaCategoryReader(prisma, cursors);
  const products = new PrismaProductRepository(prisma, cursors);
  const variants = new PrismaVariantRepository(prisma, cursors);
  const version = new CartDigest();
  const cartReader = new PrismaCartReader(prisma, cursors, version);
  const cartWriter = new PrismaCartWriter(prisma);
  const history = new PurchaseHistory(cursors);
  const orders = new PrismaOrderRepository(prisma, history);
  const payments = new PrismaPaymentRepository(prisma, history);
  const simulator = new LocalPaymentSimulator(env.PAYMENT_SIMULATION);
  return createApp(
    new UserController(
      new RegisterUser(users, passwords),
      identity,
      new UpdateProfile(users, tokens),
      new CloseAccount(new PrismaAccountCloser(prisma), tokens),
    ),
    new SessionController(
      new IssueTokens(users, passwords, sessions, tokens),
      new RevokeSession(sessions, tokens),
    ),
    identity,
    new ShopController(
      new ListShops(shops), new GetShop(shops), new CreateShop(shops), new UpdateShop(shops), new ArchiveShop(shops),
    ),
    new DesignController(new GetDesign(shops), new ReplaceDesign(updateDesign), updateDesign),
    new CategoryController(
      new CreateCategory(categories), new GetCategory(categoryReader), new ListCategories(categoryReader),
      new UpdateCategory(categories), new DeleteCategory(categories), new ListCategoryProducts(categoryReader),
      new AttachCategory(categories), new DetachCategory(categories),
    ),
    new ProductController(
      new CreateProduct(products), new ListProducts(products), new GetProduct(products),
      new UpdateProduct(products), new ArchiveProduct(products),
    ),
    new VariantController(
      new CreateVariant(variants), new ListVariants(variants), new GetVariant(variants),
      new UpdateVariant(variants), new ArchiveVariant(variants),
    ),
    new CartController(
      new GetCart(cartReader), new ListCartItems(cartReader), new GetCartItem(cartReader),
      new AddCartItem(cartWriter), new UpdateCartItem(cartWriter), new DeleteCartItem(cartWriter),
    ),
    new OrderController(
      new Checkout(new PrismaCheckout(prisma), version), new ListOrders(orders), new GetOrder(orders),
      new ListOrderShops(orders), new ListShopSales(orders), new GetShopOrder(orders),
      new AdvanceFulfillment(orders), new ListOrderItems(orders),
    ),
    new PaymentController(new PayOrder(payments, simulator), new ListPayments(payments), new GetPayment(payments)),
  );
}
