# Backend architecture

[Setup](../../README.md) · [API reference](../api/Online-Shop-API-Design-Review.md) · [Purchase sequence](Technical-Design.md) · [Database map](../database/README.md)

The API runs as a modular monolith. One Express process serves the API and Swagger UI. Each module groups its HTTP handlers, use cases, domain rules and persistence adapters. The modules share a PostgreSQL database so a purchase can update several tables atomically.

[![Express request routing through six business modules to Prisma and PostgreSQL](../diagrams/architecture.svg)](../diagrams/architecture.svg)

Arrows show runtime calls. Express selects a handler for the requested operation. The modules in the middle row are alternatives. A purchase spans multiple requests and transactions.

## How the application starts

1. [server.ts](../../src/server.ts) creates one Prisma client, connects and checks that it can read users. It starts the loopback listener and closes the server before disconnecting on shutdown.
2. [bootstrap.ts](../../src/bootstrap.ts) constructs repositories and shared services, injects them into use cases, and supplies controllers to the app.
3. [app.ts](../../src/app.ts) mounts Swagger and health separately from the API router. The router handles media negotiation, common request checks, discovery, identity endpoints and the five other module routers. [Problem Details](../../src/shared/http/problem.ts) handles errors.

## Where modules meet

| Module | Responsibility | Connection to other modules |
|---|---|---|
| [Identity](../../src/modules/identity) | Accounts, profiles, tokens | Registration creates a cart. Protected routes use `GetCurrentUser`. Closure checks shops and outstanding orders. |
| [Shops](../../src/modules/shops) | Ownership, publication, design | Shop status controls catalog visibility. Unresolved sales prevent archival. |
| [Catalog](../../src/modules/catalog) | Products, categories, variants | A variant supplies the current price and stock for cart lines. Its shop determines fulfillment. |
| [Cart](../../src/modules/cart) | Current offers and quantities | Cart reads and checkout share the [CartVersion](../../src/modules/cart/application/cart-version.ts) contract and [CartDigest](../../src/modules/cart/infrastructure/cart-digest.ts) implementation. |
| [Orders](../../src/modules/orders) | Checkout, history, fulfillment | Checkout snapshots selected cart lines. Sellers advance their own shop orders once payment succeeds. |
| [Payments](../../src/modules/payments) | Local payment attempts | Reads the saved order amount, checks current offers and updates inventory and payment state together. |

These are business relationships. For example, payment uses its own transaction adapter to access the order and stock rows. It never calls the catalog or order controller. Checkout and payment reuse [offer locking](../../src/shared/infrastructure/lock-offers.ts) and [purchase replay](../../src/shared/infrastructure/purchase-replay.ts). Both history readers use [PurchaseHistory](../../src/shared/infrastructure/purchase-history.ts).

## Follow a checkout request

```mermaid
flowchart TD
    R["POST /api/v1/orders"] --> H["OrderController.create"]
    H --> C["Checkout.execute"]
    C --> V["CartVersion"]
    C --> S["CheckoutStore"]
    D["CartDigest"] -. implements .-> V
    P["PrismaCheckout"] -. implements .-> S
    P --> DB[("PostgreSQL")]
    classDef contract fill:#e2f4ef,stroke:#147568,color:#104d44
    classDef adapter fill:#eef0fe,stroke:#6265aa,color:#353663
    class V,S contract
    class D,P adapter
```

Solid arrows show usage. Dashed arrows point from concrete adapters to the interfaces they implement.

1. **HTTP** — [order routes](../../src/modules/orders/http/order-routes.ts) authenticate the caller and require a key. [OrderController](../../src/modules/orders/http/order-controller.ts) validates the body and maps `cart_version` and `item_ids` to application fields.
2. **Application** — [Checkout](../../src/modules/orders/application/checkout.ts) asks the store to run a callback with a locked cart. It checks the version, groups items by shop and calculates totals. It can return a business conflict before placing an order.
3. **Infrastructure** — [PrismaCheckout](../../src/modules/orders/infrastructure/prisma-checkout.ts) opens the transaction, handles retries, locks rows and supplies the callback with a `place` operation on the same connection.
4. **Response** — the controller maps a conflict to 409 or returns 201 with a Location and the [order representation](../../src/modules/orders/http/order-response.ts).

**Domain rules** stay independent of HTTP and persistence. For example, [order.ts](../../src/modules/orders/domain/order.ts) calculates aggregate progress and the next allowed fulfillment step. [AdvanceFulfillment](../../src/modules/orders/application/advance-fulfillment.ts) applies those rules to the locked record.

## Module behavior

### Authentication

`SessionController` validates the grant and calls `IssueTokens`. Credential grants verify the password with Argon2id and create a session. Refresh grants replace both hashes and deadlines in one conditional update. A second request using the previous refresh token cannot match that row.

`OpaqueTokens` generates independent 32-byte random values. PostgreSQL stores only SHA-256 digests. `GetCurrentUser` resolves the bearer token to an active user. `RevokeSession` deletes only the matching session. Expired credentials fail lookup even if the row remains.

### Account closure

`CloseAccount` requires the current authenticated profile and its matching validator. The database transaction locks the user, session and owned shops, checks for active shops and unresolved buyer or seller orders, sets `users.deleted_at` and removes all sessions. Unpaid orders and undelivered shop orders block closure. Sign-in checks that the user is still active under a row lock before creating a session. Checkout and shop writes also lock the active account.

### Shop management

Creation inserts an inactive shop with its light design in one transaction. Owner writes lock the active user before the shop, then compare the relevant management ETag while holding the shop lock. Design edits and shop edits use separate representations. Archive is terminal and keeps historical references. It is blocked while the shop has unpaid or undelivered sales.

Public lists include active shops only. Signed cursors bind the last shop ID to the visible collection, filters, order and page size. Use the same high-entropy CURSOR_SECRET on all instances for stable pagination across restarts.

### Catalog products and categories

Product creation inserts a draft and its required initial variant in one transaction. A conflicting product slug or variant SKU rolls back both writes. Owner edits lock the user, shop, product and current variants before comparing the management ETag. Only draft and active states are writable through PATCH. DELETE archives the product and preserves its history, variants and category links. Archived products are read-only through the product endpoints.

Public listings include only active products in active shops. Shop owners can filter by product status in the management view. Product details and all product lists use the same query for prices and availability.

Public category reads require an active shop. Owners use `view=manage` for private reads, including archived shops. Archived shops are read-only. Category changes lock the account, shop and category before checking the management ETag. Membership changes also lock the product before the category. The junction table enforces same-shop references. Category deletion requires an empty membership set.

Catalog cursors bind the collection, viewer, filters, order and page size. Product pages aggregate non-archived variants. The minimum price includes out-of-stock variants and is null when none remain. Both price bounds must match a single variant. Availability requires an active shop, an active product and positive stock on at least one non-archived variant.

### Product variants

Variant writes lock the account, shop and product before locking the target variant. Locking the parent product serializes changes to its variant set with publication and prevents concurrent archives from removing the last variant of an active product. PostgreSQL enforces unique SKUs per shop and unique attribute combinations per product among non-archived variants.

Management responses expose SKU and quantity only to the owner. Archived variants remain read-only in management views. Public reads exclude them. A zero quantity makes an otherwise published variant unavailable.

### Cart

Registration creates one cart per user. Authenticated cart routes derive the owner from the token. Reads use a repeatable snapshot for current prices, publication state and stock. The version covers the cart ID and the ordered line IDs, variant IDs, quantities, prices and availability. Amounts use integer USD cents with bounds checked before JSON conversion.

Writes lock the account and cart before checking the scoped line and its current offer. PATCH and DELETE compare the individual item ETag while holding the locks. Adding a variant stores the original result in the same transaction as the line. A transaction-scoped advisory lock rejects concurrent uses of the same key with 409 and Retry-After. A retry replays the original outcome for 24 hours even after a price change or line removal. No cart operation reserves or decrements stock.

### Checkout and fulfillment

Checkout locks the buyer and cart, then locks shops, products and variants in a consistent order. It uses the same CartVersion implementation as GET /users/me/cart. The selection must contain 1 to 100 distinct line IDs from that cart. Prices and availability come from the locked rows. The use case groups selected lines by shop and sums integer amounts before writing the order, shop orders and immutable item snapshots. Only selected cart lines are removed. The transaction also stores the replay result.

Buyer history is scoped to the authenticated user. Merchant history is scoped to an owned shop. Both parties can read the relevant shop order and its items. Fulfillment locks the parent order and child shop order before checking the merchant ETag, paid state and next step. The domain derives aggregate progress from the child states.

### Simulated payment flow

`POST /api/v1/orders/{orderId}/payments` requires a bearer token and an `Idempotency-Key`. The server reads the amount from the order. The request has no body.

1. Middleware authenticates the buyer. PaymentController validates the order ID and key, then passes `buyerId`, `orderId` and `key` to PayOrder.
2. PayOrder calls PaymentStore.payOnce. The Prisma adapter binds all reads, writes and locks to the same connection.
3. Check for a saved result scoped to the authenticated buyer, order and key. For a new attempt, lock the buyer-owned order before checking its paid state. A new key on a paid order produces HTTP 409.
4. Lock the shops, products and variants in stable ID order. Recheck publication and stock. Check the payment state and all quantities while holding the locks. Insufficient stock leaves every quantity unchanged.
5. On simulated success, reduce stock, record a `succeeded` attempt and mark the order `paid`. On a simulated decline, record a `failed` attempt and leave the order `unpaid`. An unexpected database error rolls back the entire transaction.
6. Store the replay result in the same transaction. After commit, respond with HTTP 201 and the created Payment. A new attempt requires a new key.

See [transaction outcomes](Technical-Design.md) for retry windows and [PostgreSQL](../database/README.md) for constraints and triggers.
