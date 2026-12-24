# Online Shop — technical design and data model

The project covers the backend only. It uses TypeScript, Node.js, Express, Prisma ORM and PostgreSQL. Swagger UI serves as the manual API client. No separate frontend is planned.

[Backend architecture and payment flow](Backend-Architecture.md) · [PostgreSQL schema and relationships](database/README.md) · [ERD](database/erd.png)

## Agreed scope

- One buyer order can contain multiple shop orders.
- A junction table links products to categories. Product representations omit `category_ids`.
- All amounts use USD.
- The backend simulates payments locally. External payment integrations, order cancellations, returns and refunds are out of scope.
- The Express application follows OOP and SOLID principles.

## 1. Products and categories

| Table | Relevant columns | Constraints |
|---|---|---|
| products | id, shop_id, title, … | PRIMARY KEY (id), UNIQUE (shop_id, id) |
| categories | id, shop_id, name, … | PRIMARY KEY (id), UNIQUE (shop_id, id) |
| product_categories | shop_id, product_id, category_id | PRIMARY KEY (product_id, category_id) |

All three junction columns are required. Two composite foreign keys prevent cross-shop links.

- `(shop_id, product_id) → products(shop_id, id)`
- `(shop_id, category_id) → categories(shop_id, id)`

The backend derives `shop_id` from the product and verifies shop ownership. An index on `(category_id, product_id)` supports reverse lookups. Products can start without a category. Deleting a category that still has products attached returns HTTP 409.

| Request relative to `/api/v1` | Result |
|---|---|
| GET /products/{productId}/categories | List a product’s categories |
| GET /categories/{categoryId}/products | List products in a category |
| PUT /products/{productId}/categories/{categoryId} | Create the link or leave an existing link unchanged |
| DELETE /products/{productId}/categories/{categoryId} | Remove only the link |

Product, ProductCreate and ProductPatch omit `category_ids`. Product responses link to the category collection. The `GET /products?category_id=…` filter remains available in the contract. Membership PUT and DELETE requests are exempt from `If-Match` because the link has no editable fields.

## 2. Prices and carts

Store and transmit all monetary values as integer USD cents. For example, $19.99 becomes `1999`. Keep the existing amount field names and document their unit in OpenAPI.

- Shops have no currency selector. Price filters need no currency parameter.
- Cart uses a single `total_amount` field instead of a `totals` array.
- OrderCreate accepts `cart_version` and `item_ids`. Selected lines from different shops can share one order.
- The backend calculates line amounts, shop subtotals and the order total. OrderItem captures the price at checkout.

## 3. Simulated payments

Each Payment records one attempt. The API omits provider selection, external checkout URLs, expiration times and external payment links.

1. The buyer calls `POST /orders/{orderId}/payments` with an `Idempotency-Key`. The buyer supplies neither the amount nor the outcome.
2. The backend checks ownership and payment eligibility, then reads the amount from the order.
3. The standard simulation succeeds immediately.
4. One transaction records Payment and Order.payment_status. Success produces `succeeded` and `paid`. A decline produces `failed` and `unpaid`. A retry after failure needs a new key.
5. Repeating an identical request with the same key replays the original result. Concurrent requests with different keys must still produce at most one successful payment.

ShopOrder states determine fulfillment progress independently of payment status.

## 4. Inventory updates in PostgreSQL

Check availability when adding items to a cart and at checkout. Neither step reserves or decrements stock. An unpaid order stays `pending` and can be paid once all items are available.

Process payment in one transaction.

1. Lock the order row and verify the buyer, idempotency key and payment state.
2. Sum OrderItem quantities by `variant_id`. Lock the corresponding `product_variants` rows in consistent ID order using `SELECT FOR UPDATE`.
3. If any variant is missing or has insufficient stock, reject the entire request with HTTP 409. Use the saved order total for payment.
4. On simulated success, reduce all quantities, record the payment, mark the order `paid` and save the replay response. Roll back the transaction on unexpected errors.
5. A partial unique index on `payments(order_id)` covering only `succeeded` rows prevents duplicate successful payments.
