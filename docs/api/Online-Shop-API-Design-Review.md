# Online Shop API reference

The local base URL is `http://127.0.0.1:3000/api/v1`. All paths below are relative to that base. The 53 operations cover 30 paths. Use [Swagger UI](http://127.0.0.1:3000/) for manual requests or [the YAML contract](https://github.com/narek-webdev/online-shop-api/blob/main/openapi.yaml) for exact schemas. The static preview disables request submission.

[Access](#access) · [HTTP conventions](#http-conventions) · [Resources](#resources) · [Endpoint inventory](#endpoint-inventory) · [Design rationale](#design-rationale)

## Access

One account can buy from multiple shops and own multiple shops. Permissions depend on the target resource. There is one owner per shop and no global administrator role.

| Code | Caller | Scope |
|---|---|---|
| P | Public | Active shops, published products, unarchived variants and public categories |
| U | Authenticated user | Their profile, cart, purchases and owned shops |
| O | Shop owner | Manage the target shop, design and catalog. Use `view=manage` for owner reads where supported. |
| B | Buyer | The whole order, its shop orders, snapshots and payment attempts |
| M | Merchant | Only the shop orders and items for a shop they own |

A slash in the inventory allows either listed caller. The server derives identity from the bearer token. A nested ID must belong to its parent. An inaccessible private resource can return 404.

## HTTP conventions

| Request | Required value |
|---|---|
| Accept | `application/vnd.online-shop.v1+json` or `*/*` |
| Protected operation | `Authorization: Bearer <access_token>` |
| JSON creation, token issuance or full design replacement | `Content-Type: application/json` |
| PATCH | `Content-Type: application/merge-patch+json` |
| Edit or delete a versioned resource | `If-Match` with the latest quoted ETag for that representation |
| Add a line, check out or pay | One nonblank, case-sensitive `Idempotency-Key` of 1–128 characters |

Use UUIDs for resource IDs and snake_case for JSON fields. Timestamps use UTC. Monetary amounts are integer USD cents between 0 and 9,007,199,254,740,991. A line holds 1–999 units. Request bodies are limited to 16 KiB. Send no body on GET, HEAD, DELETE, membership PUT or payment POST. Token revocation and category membership changes require no ETag.

### Sessions

Registration creates a user and cart. Sign in separately with `grant_type=credentials`. The token response includes `access_token`, `refresh_token`, `token_type`, `expires_in` and `refresh_expires_in`. The access token lasts 15 minutes and the refresh token lasts 30 days. Using `grant_type=refresh_token` rotates both. Revoking the current session leaves other devices signed in. Account closure revokes all sessions.

### Responses and pagination

Single resources use `data`, `links` and `actions`. Collections put enveloped items in `data` and add `page.limit` and `page.next_cursor`. Follow the `next` link with the same authorization and filters. Invalid cursors return 400. Restart from the first page if the cursor expires.

The default page size is 20 and the range is 1–100. Prefix a sort field with `-` for descending order. Lists default to newest first except cart lines, which default to oldest first.

| Collection | Filters where supported | Sort fields |
|---|---|---|
| Shops | Public `q` or owner `status` | `created_at`, `title` |
| Products | `shop_id`, repeated `category_id`, `q`, `min_price`, `max_price`, `is_available`, management `status` | `created_at`, `title`, `min_price` |
| Categories | `q` | `created_at`, `name` |
| Variants | `is_available` | `created_at` |
| Orders, shop orders, payments | `status`, inclusive `created_from`, exclusive `created_to` | `created_at` |
| Cart items, order items | Pagination only | `created_at` |

Both price bounds must match one variant. The product minimum includes unarchived variants even when out of stock. Public reads without authorization can be cached for 60 seconds. Authenticated and private responses use `private, no-store`. Conditional reads can return 304.

### Errors and retries

Errors use `application/problem+json`. Read `code` for client logic, `detail` for context and `errors[].pointer` for individual fields. Each write operation allows 15 requests per minute per IP per process.

| Status | Client action |
|---|---|
| 400 / 422 | Correct syntax, parameters, headers or grants for 400. Fix body validation errors for 422. |
| 401 / 403 / 404 | Check the session, caller permissions and nested IDs. |
| 405 / 406 / 413 / 415 | Check Allow, Accept, body size and Content-Type respectively. |
| 409 | Inspect the conflict code. Retry a pending request unchanged after the indicated delay. |
| 428 / 412 | Supply the missing validator or fetch the latest representation before retrying a stale edit. |
| 429 / 503 | Observe Retry-After. Preserve the original key for identical retries. |
| 500 | Check server logs before repeating a write. |

Cart additions and checkout results are replayable for 24 hours. Payment results are replayable for seven days. A retry with the same key can replay a saved conflict. Use a new key after correcting the request.

## Resources

| Schema | Fields beyond common | State / interpretation |
|---|---|---|
| UserPrivate | name, surname, email | Only self. Password never returned. |
| Shop | owner_id (owner-view only), title, description, slug, status | active, inactive, archived (terminal). Only active shops are public. |
| ShopDesign | shop_id, theme_type, font_family, font_size, primary_color, background_color, text_color, button_color, button_text_color, button_border_radius, card_background_color, card_border_radius | theme_type light/dark. Colors #RRGGBB, font 8–72 px, radius 0–64 px. The font family allows up to 100 characters. The default theme is light. |
| Product | shop_id, title, description, slug, images (HTTPS URI array max 10), status, is_available, min_price | draft, active, archived. Availability requires an active shop and product with an in-stock, unarchived variant. The minimum price is null when no unarchived variants remain. |
| ProductVariant | product_id, sku (owner view only, 1–80), attributes (object string keys to string values max 20), price, qty (owner view only), is_available | qty 0–999999. Availability requires stock and publication. |
| Category | shop_id, name, slug, description | Flat collection, no nested hierarchy assumed. |
| Cart | user_id, items_count, total_amount, version (opaque checkout precondition) | Authenticated user singleton, items separate. The total is provisional. |
| CartItem | cart_id, product_id, variant_id, shop_id, qty, unit_price, amount, is_available | Price/availability can change. The client sends only variant and qty. Unique variant per cart. POST duplicate variant = 409, PATCH quantity is absolute. |
| Order | user_id, status, total_amount, payment_status | Aggregate status derived from shop orders: pending, confirmed, processing, partially_completed, completed. Payment state is unpaid or paid. |
| ShopOrder | order_id, shop_id, status, subtotal | pending, confirmed, processing, shipped, delivered. Merchant view only its own subtotal. |
| OrderItem | shop_order_id, product_id, variant_id, product_title, variant_attributes, qty, unit_price, total_amount | Immutable sale snapshot. Later catalog edits preserve purchase history. |
| Payment | order_id, amount, status | Simulated attempt, succeeded or failed. |

The table omits common IDs and timestamps. ShopDesign uses shop_id as its identifier. The server calculates totals and availability. Checkout rechecks availability under lock.

### Request schemas

| Schema | Writable fields and requirements |
|---|---|
| RegisterInput | name, surname, email, password are required. The write-only password must contain 12–128 characters. Omit role and owner_id. |
| TokenGrantInput | Use `grant_type=credentials` with email and password or `grant_type=refresh_token` with a refresh token. Password and refresh_token writeOnly. No mixed fields. |
| UserPatch | name, surname, email optional, at least one. Email verification is outside scope. |
| ShopCreate | title, slug required. Description optional. The token identifies the owner. Initially inactive. |
| ShopPatch | title, slug, description, status (active/inactive only). Archive via DELETE. |
| DesignReplace | all design fields required (not metadata). DesignPatch same fields optional, at least one. |
| ProductCreate | title, slug required, description/images optional. The initial status is draft. Supply initial_variant using VariantCreate. |
| ProductPatch | title, slug, description, images, status (draft/active only) optional. |
| VariantCreate | sku, attributes, price, qty required. VariantPatch same fields optional. |
| CategoryCreate | name, slug required. Description optional. CategoryPatch same fields optional. |
| CartItemCreate | variant_id, qty required. CartItemPatch: qty required. Use DELETE to remove a line. |
| OrderCreate | cart_version, item_ids (unique nonempty cart item UUID list, max 100) required. No client prices. |
| FulfillmentPatch | status required, next allowed step only. |

PATCH requires at least one writable field and rejects null for non-nullable fields. The server checks ownership and same-shop relationships. Archiving the last unarchived variant of an active product returns 409. Read cart and order items through their paginated collections.

## Endpoint inventory

Access codes are defined [above](#access). Successful resource creation returns 201 and a Location. Registration points to `/users/me`, which requires a subsequent sign-in. Read the problem code for details when a request fails.

| Method | URI | Access | Body/input | Success schema/status | Special conflicts |
|---|---|---|---|---|---|
| GET | / | P/U | — | 200 EntryPoint | — |
| POST | /users | P | RegisterInput | 201 UserPrivate | 409 email conflict (generic detail) |
| POST | /auth/tokens | P | TokenGrantInput | 200 TokenPair | 400 invalid grant (generic error, no account enumeration) |
| DELETE | /auth/tokens/current | U | — | 204 | revokes current access and associated refresh grant. An expired or revoked credential may yield 401 on retry |
| GET | /users/me | U | — | 200 UserPrivate | — |
| PATCH | /users/me | U | UserPatch | 200 UserPrivate | 409 email conflict |
| DELETE | /users/me | U | — | 204 | 409 outstanding orders or owned active shop |
| GET | /users/me/shops | U | pagination, status | 200 Shop[] (management) | — |
| GET | /shops | P | pagination, q | 200 Shop[] (public) | — |
| POST | /shops | U | ShopCreate | 201 Shop (owner) | 409 slug conflict |
| GET | /shops/{shopId} | P/O | view | 200 Shop | 404 nonpublic without manage |
| PATCH | /shops/{shopId} | O | ShopPatch | 200 Shop (owner) | 409 slug or state conflict |
| DELETE | /shops/{shopId} | O | — | 204 | 409 unresolved orders |
| GET | /shops/{shopId}/design | P/O | view | 200 ShopDesign | — |
| PUT | /shops/{shopId}/design | O | DesignReplace | 200 ShopDesign | complete replacement |
| PATCH | /shops/{shopId}/design | O | DesignPatch | 200 ShopDesign | — |
| GET | /products | P | product filters | 200 Product[] | — |
| GET | /shops/{shopId}/products | P/O | product filters, view, status (manage only) | 200 Product[] | — |
| POST | /shops/{shopId}/products | O | ProductCreate | 201 Product (owner) | 409 sku/slug conflict |
| GET | /products/{productId} | P/O | view | 200 Product | — |
| PATCH | /products/{productId} | O | ProductPatch | 200 Product (owner) | 409 slug/state |
| DELETE | /products/{productId} | O | — | 204 | archive, history retained |
| GET | /products/{productId}/variants | P/O | view, is_available | 200 ProductVariant[] | — |
| POST | /products/{productId}/variants | O | VariantCreate | 201 ProductVariant (owner) | 409 sku/duplicate attributes |
| GET | /variants/{variantId} | P/O | view | 200 ProductVariant | — |
| PATCH | /variants/{variantId} | O | VariantPatch | 200 ProductVariant (owner) | 409 sku/attributes |
| DELETE | /variants/{variantId} | O | — | 204 | 409 last variant of saleable product |
| GET | /shops/{shopId}/categories | P/O | view, q | 200 Category[] | — |
| POST | /shops/{shopId}/categories | O | CategoryCreate | 201 Category | 409 slug conflict |
| GET | /categories/{categoryId} | P/O | view | 200 Category | — |
| PATCH | /categories/{categoryId} | O | CategoryPatch | 200 Category | 409 slug conflict |
| DELETE | /categories/{categoryId} | O | — | 204 | 409 while category still assigned |
| GET | /categories/{categoryId}/products | P/O | product filters, view | 200 Product[] | — |
| GET | /products/{productId}/categories | P/O | view, q | 200 Category[] | — |
| PUT | /products/{productId}/categories/{categoryId} | O | — | 204 | same shop only |
| DELETE | /products/{productId}/categories/{categoryId} | O | — | 204 | detach only |
| GET | /users/me/cart | U | — | 200 Cart | — |
| GET | /users/me/cart/items | U | pagination | 200 CartItem[] | — |
| POST | /users/me/cart/items | U | CartItemCreate | 201 CartItem | 409 duplicate/unavailable |
| GET | /users/me/cart/items/{itemId} | U | — | 200 CartItem | — |
| PATCH | /users/me/cart/items/{itemId} | U | CartItemPatch | 200 CartItem | 409 stock/availability |
| DELETE | /users/me/cart/items/{itemId} | U | — | 204 | — |
| GET | /orders | U | status, date filters | 200 own Order[] | — |
| POST | /orders | U | OrderCreate | 201 Order | 409 stale cart version, availability or price mismatch |
| GET | /orders/{orderId} | B | — | 200 Order | — |
| GET | /orders/{orderId}/shop-orders | B | status, date filters | 200 ShopOrder[] | — |
| GET | /shops/{shopId}/orders | M | status, date filters | 200 ShopOrder[] (merchant view) | — |
| GET | /shop-orders/{shopOrderId} | B/M | — | 200 ShopOrder | — |
| PATCH | /shop-orders/{shopOrderId} | M | FulfillmentPatch | 200 ShopOrder | 409 invalid transition / unpaid fulfillment |
| GET | /shop-orders/{shopOrderId}/items | B/M | pagination | 200 OrderItem[] | — |
| POST | /orders/{orderId}/payments | B | No body | 201 Payment | 409 already paid or insufficient stock |
| GET | /orders/{orderId}/payments | B | status, date filters | 200 Payment[] | — |
| GET | /payments/{paymentId} | B | — | 200 Payment | — |

## Design rationale

- **Scoped membership** — products and categories connect through a bodyless PUT or DELETE. Both composite foreign keys include the same shop ID. A product can belong to several categories.
- **Separate lifecycles** — archiving removes listings from public views while preserving order history. Unpaid orders and unfinished deliveries block shop archival and account closure for the affected parties. Active shops also block account closure.
- **Independent fulfillment** — checkout freezes prices. Payment checks current stock. Each merchant sees their part of the sale. The buyer sees aggregate progress.
- **HTTP interface** — links identify related resources and actions describe allowed writes. Each protected request carries its own credentials. The server maintains revocable session records. The token grant is specific to this API.

## References

- Roy Fielding, REST chapter: https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm
- HTTP Semantics RFC 9110: https://www.rfc-editor.org/rfc/rfc9110.html
- HTTP Caching RFC 9111: https://www.rfc-editor.org/rfc/rfc9111.html
- PATCH RFC 5789: https://www.rfc-editor.org/rfc/rfc5789.html
- JSON Merge Patch RFC 7396: https://www.rfc-editor.org/rfc/rfc7396.html
- RFC 9457 Problem Details: https://www.rfc-editor.org/rfc/rfc9457.html
- OWASP API Security Top 10: https://owasp.org/API-Security/editions/2023/en/0x11-t10/
- OpenAPI 3.1.1: https://spec.openapis.org/oas/v3.1.1.html
