# Online Shop API — Design Review

Backend-only design for TypeScript, Node.js, Express and PostgreSQL. Swagger UI is the manual client. See [technical design](Technical-Design.md) for the transaction design.

## 1. Scope

- An authenticated user can buy from any shop and own multiple shops. A shop has exactly one owner; no platform admin, additional shop members or global role.
- Products belong to one shop; variants have separate prices and stock; categories are shop-specific and products can have multiple categories within their shop.
- Shop design is a JSON configuration singleton, not a collection of independently managed UI components.

A single cart spans shops. Checkout groups selected items by shop and preserves immutable snapshots. ProductCategory represents membership in the PostgreSQL product_categories table. Both endpoints of a membership belong to the same shop.

## 2. Global API conventions
Base: https://api.example.com/api/v1 (placeholder host). All IDs are UUID strings except the design singleton identified by shop_id, opaque cursors/versions, and fixed alias me. URI segments use kebab-case; JSON fields use snake_case. All persistent resource representations include read-only id, created_at, updated_at (UTC RFC 3339 date-time), except ShopDesign which has shop_id instead of id. Derived status/total fields update timestamps when their visible representation changes.

Strings are UTF-8. Money = nonnegative safe JSON integer in USD cents; quantity is an integer. Positive quantities 1–999, money amounts 0–9007199254740991;  UUID path parameters required. Timestamp formats, finite bounds, enums, required properties and read-only/write-only flags go into OpenAPI.

Success representations, excluding 204/304, use proposed custom media type application/vnd.online-shop.v1+json. Its contract is documented below; it is not an existing standard. Request bodies use application/json for creation, application/merge-patch+json for PATCH (null only clears explicitly nullable fields), and application/json for PUT replacement. Errors use application/problem+json. Accept may specify the success type or */*; unsupported acceptable types produce 406. Unsupported request types produce 415. No body on GET, HEAD, 204 or 304. HTTPS required.

### 2.1 Envelopes and runtime hypermedia
Collection responses include enveloped items, links, authorized actions and cursor metadata.

Single response: { "data": <resource>, "links": [...], "actions": [...] }.

### 2.2 Pagination, filtering and sorting
All listed collection GETs accept limit (1–100, default 20), cursor (opaque, optional), sort (route-specific allowlist). Stable sorting includes id tie-breaker. Default is created_at descending except cart items (created_at ascending) and links to next carry existing filters. Cursor is bound to query and viewer; invalid or mismatched cursor = 400. No guaranteed total count. Filter values: query parameter strings, exact enum membership, repeated category_id (OR), search max 120 chars. Products: shop_id, category_id where applicable, q, min_price, max_price, is_available; min/max compare any eligible variant and must satisfy min <= max. Shops: q. Orders/shop-orders/payments: status, created_from, created_to (RFC 3339; from inclusive/to exclusive), where relevant. Variants: is_available. Categories: q. Sort products by created_at, title, min_price; shops by created_at/title; categories by created_at/name; other collections by created_at. Unknown filters/sort options = 400.

### 2.3 Authentication and access
Bearer access token in Authorization header. No authentication credentials in query parameters. The term grant describes an application-specific credential issuance contract (not OAuth password grant). Token issuance receives credentials via HTTPS JSON body, response no-store. No server-side conversational session required; token/account/revocation validity may be checked as resource state. No token lifetimes or claims are asserted implemented; proposed access expiry 15 min, refresh expiry 30 days with rotation. Login/refresh errors avoid user enumeration. Explicit access checks: buyer ownership for orders/cart; single shop owner and shop-scoped IDs for merchant routes; both for shared suborders, but seller response excludes unrelated shop data or buyer email/address unless explicitly needed. Never authorize by client-supplied user_id/owner_id/price. Public reads show active shops, active products and their variants/categories only. Owner-only management listings use view=manage (auth required); private responses never enter shared cache. Inaccessible object IDs return 404 consistently; a known route with a clearly insufficient role may return 403. No password, token, raw card credentials, bank keys in resource responses. Allowlist writable fields; reject unknown/read-only properties with 422. Rate limit token issuance and state-changing operations; 429 + Retry-After.

### 2.4 Caching, concurrency and retry policy
Anonymous catalog GETs and public design: Cache-Control: public, max-age=60, Vary: Accept; ETag plus If-None-Match supports 304. Cart/orders/identity/payment/management and all authenticated responses: Cache-Control: private, no-store. Mutable individual resources use strong ETag on GET (even no-store responses can convey validators for an immediate update). PUT/PATCH/DELETE require If-Match of that exact target resource (owner-management GET supplies the validator for its writable representation; token revocation and bodyless category membership operations are exempt): absent = 428, mismatch = 412. No If-Match of an unrelated resource. Successful update returns current ETag. Conditional GET applies to public entries; invalidation of cached representations must be addressed by deployment and documented freshness is a maximum staleness tolerance, not guaranteed real-time stock.

POST order/payment requests and cart item addition require Idempotency-Key (opaque case-sensitive string 1–128 chars). Scope is authenticated actor + method + target + key. Match same request body and critical headers; replay original status, body and Location. Same key with different request = 409; in-flight duplicate = 409 with retry guidance. Proposed retention 24h, for payment 7 days; no promises outside retention. PUT/DELETE retain intended idempotent effect even if later response codes differ. PATCH operations replace specified properties rather than incrementing values, and require ETags; protocol does not make PATCH inherently idempotent.

### 2.5 Error and response rules
- 200 read/update; 201 resource created + Location + representation; 204 successful delete/revocation without content; 304 only conditional GET preserving relevant cache headers; 202 only if explicitly modeled deferred acceptance (not needed for creation of an immediately visible pending resource).
- Common errors: 400 syntax/query/header malformed; 401 invalid/missing credentials on protected requests + WWW-Authenticate: Bearer; 403 forbidden; 404 absent/inaccessible target; 405 unsupported method + Allow; 406 representation not acceptable; 409 state conflict/duplicate/conflicting idempotency reuse; 412 stale If-Match; 415 content type; 422 valid JSON but invalid field or instruction; 428 missing required precondition; 429 rate limit + Retry-After; 500 unexpected; 502/503/504 dependency/service failures where appropriate. No stack traces.
- Problem schema (RFC 9457): type (URI), title, status, detail, instance (URI), code (stable application extension), errors (optional array of {pointer, code, message}). Example: 409 order-not-payable; 422 validation-error; 412 stale-representation. Status in body must agree with HTTP status; type URI identifies stable problem semantics.

## 3. Representation catalog and state
All fields listed here are response data unless explicitly write-only. Common fields from section 2 omitted for brevity. IDs are read-only relationships unless named in a request schema. Limits: name/title 1–120, description 0–2000, slug 1–100 lowercase URL-safe, reason 1–500, email valid format max 254. Actively used slug unique in its scope (shop globally, products/categories per shop). Public representations omit confidential fields listed below.

| Schema | Fields beyond common | State / interpretation |
|---|---|---|
| UserPrivate | name, surname, email | Only self. Password never returned. |
| Shop | owner_id (owner-view only), title, description, slug, status | active, inactive, archived (terminal); public only active. |
| ShopDesign | shop_id, theme_type, font_family, font_size, primary_color, background_color, text_color, button_color, button_text_color, button_border_radius, card_background_color, card_border_radius | theme_type light/dark; colors #RRGGBB, font 8–72 px, radius 0–64 px; font_family max 100; initial default design proposed. |
| Product | shop_id, title, description, slug, images (HTTPS URI array max 10), status, is_available, min_price | draft, active, archived; read-only availability derived from saleable variant + public product/shop; min_price nullable when no variants. |
| ProductVariant | product_id, sku (owner view only, 1–80), attributes (object string keys to string values max 20), price, qty (owner view only), is_available | qty 0–999999; availability derived from qty > 0 and publication state;  |
| Category | shop_id, name, slug, description | Flat collection, no nested hierarchy assumed. |
| Cart | user_id, items_count, total_amount, version (opaque checkout precondition) | Authenticated user singleton, items separate; total provisional and calculated. |
| CartItem | cart_id, product_id, variant_id, shop_id, qty, unit_price, amount, is_available | Price/availability can change; client sends only variant and qty. Unique variant per cart; POST duplicate variant = 409, PATCH quantity is absolute. |
| Order | user_id, status, total_amount, payment_status | Aggregate status derived from shop orders: pending, confirmed, processing, partially_completed, completed; payment_status unpaid, paid. |
| ShopOrder | order_id, shop_id, status, subtotal | pending, confirmed, processing, shipped, delivered. Merchant view only its own subtotal. |
| OrderItem | shop_order_id, product_id, variant_id, product_title, variant_attributes, qty, unit_price, total_amount | Immutable sale snapshot; unavailable/deleted source product doesn't alter history. |
| Payment | order_id, amount, status | Simulated attempt, succeeded or failed. |

Global schema requirements: timestamps required, fields listed non-null unless marked nullable. Owner-only/buyer-only fields are not required in other views; separate public/owner and buyer/merchant schemas avoid leaking fields. All calculated totals and states not explicitly writable are read-only. Cart/variant availability flags are informational, not a guarantee of checkout success.

### 3.1 Request schemas
| Schema | Writable fields and requirements |
|---|---|
| RegisterInput | name, surname, email, password (required; writeOnly, 12–128 characters); no role or owner_id. |
| TokenGrantInput | oneOf: grant_type=credentials with email/password; grant_type=refresh_token with refresh_token. Password and refresh_token writeOnly. No mixed fields. |
| UserPatch | name, surname, email optional, at least one; email change verification policy is a proposed future decision. |
| ShopCreate | title, slug required; description optional; owner derived. Initially inactive. |
| ShopPatch | title, slug, description, status (active/inactive only). archive via DELETE. |
| DesignReplace | all design fields required (not metadata). DesignPatch same fields optional, at least one. |
| ProductCreate | title, slug required, description/images optional; status defaults draft; initial_variant: VariantCreate required. |
| ProductPatch | title, slug, description, images, status (draft/active only) optional. |
| VariantCreate | sku, attributes, price, qty required. VariantPatch same fields optional. |
| CategoryCreate | name, slug required; description optional. CategoryPatch same fields optional. |
| CartItemCreate | variant_id, qty required. CartItemPatch: qty required; zero not allowed, use DELETE. |
| OrderCreate | cart_version, item_ids (unique nonempty cart item UUID list, max 100) required. No client prices. |
| FulfillmentPatch | status required, next allowed step only. |

PATCH requires at least one allowed field and rejects null for non-nullable fields. Categories/product/variant relations validated against shop ownership. Owner deletion or archival of last variant is refused (409) while product is saleable. No nested responses with unbounded arrays; items are subcollections except bounded attributes, photos and cart selections.

## 4. Endpoint inventory — proposed API contract
Every row inherits common errors and response headers from section 2; relevant domain-specific errors are listed in the last column. Location points to an accessible GET URI. All GET collections use section 2.2 parameters when applicable; single GETs take only path IDs and allowed view. Public GETs use public cache policy; auth routes use private policy. All mutations follow the global precondition/idempotency rules. U = authenticated user, O = owner of target shop, B = buyer of target order, P = public, M = merchant owner of relevant shop order. Owner management GETs use view=manage to reveal draft/archived objects; any public GET without manage returns public fields.

| Method | URI | Access | Body/input | Success schema/status | Special conflicts |
|---|---|---|---|---|---|
| GET | / | P/U | — | 200 EntryPoint | — |
| POST | /users | P | RegisterInput | 201 UserPrivate | 409 email conflict (generic detail) |
| POST | /auth/tokens | P | TokenGrantInput | 200 TokenPair | 400 invalid grant (generic error, no account enumeration) |
| DELETE | /auth/tokens/current | U | — | 204 | revokes current access and associated refresh grant; expired/revoked credential may yield 401 on retry |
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

TokenPair schema: access_token, refresh_token (both secrets only returned at issuance), token_type=Bearer, expires_in (seconds), refresh_expires_in (seconds). Location for POST /users = /users/me, interpreted with the new user's subsequent credential; creation response itself is no-store. No access token is issued by registration. Locations for other creates: /shops/{id}, /products/{id}, /variants/{id}, /categories/{id}, /users/me/cart/items/{id}, /orders/{id}, /payments/{id}. No Location required for token grants because secret credentials are issued rather than exposed as dereferenceable public resources. The token response includes a revoke action for the current access grant. The token contract is application-specific, not a claim of OAuth conformance.

## 5. Checkout and fulfillment

Checkout verifies the cart version and selected lines, creates one Order with one ShopOrder per shop and removes those lines atomically. No stock is reserved. Simulated payment locks the order and variants. Only a successful transaction decreases stock. Insufficient stock gives 409 without partial changes. Duplicate keys replay the result. Only one successful payment per order is allowed.

After payment the owner advances pending → confirmed → processing → shipped → delivered. The aggregate is completed when all shops deliver, partially_completed when some deliver, pending or confirmed for uniform early states, and processing otherwise.

**Archive** deleting a shop/product removes from active catalog but preserves order snapshots and readable history for authorized parties; account deletion blocked until unresolved commerce is resolved. Category delete is refused while assigned. Inactive shop is also not public. DELETE replay may return 404, while intended removal remains unchanged.
**Addresses/shipping** status-based fulfillment is in scope; delivery addresses, shipment tracking and physical delivery contracts are intentionally deferred, so this is not yet a complete real-world checkout platform. Email verification, password reset/change and account recovery also deferred.

## 6. REST compliance audit (design level)
| Constraint | Contract evidence | What cannot be verified without a server |
|---|---|---|
| Client–Server | Independent resource URIs and documented representations; no database assumptions | Separation of deployed UI and business services |
| Stateless | Each protected request carries credentials and request-specific context; cart/order are resource state | Whether implementation relies on prior conversational session context |
| Cacheable | Explicit public/private/no-store policy, Vary, conditional GET, 304 and ETag | Correct cache handling and freshness across shared intermediaries |
| Uniform Interface — resource identification | Stable paths, singleton paths, scoped collection URIs | URI availability |
| Uniform Interface — manipulation through representations | Explicit creation/patch/replacement schemas; not SQL or functions | Correct handling of state |
| Uniform Interface — self-descriptive messages | HTTP semantics, media types, headers, status and Problem Details | Runtime protocol behavior |
| Uniform Interface — HATEOAS | Entry point, defined media type and relation/action vocabulary, state-dependent links/actions | Links actually present and client navigating affordances without assuming paths |
| Layered System | HTTP-compatible cache/auth/message contract, no client dependence on internal service topology | Actual proxies, gateway, load balancer, service isolation |
| Code on Demand | Not used; optional REST constraint | Not applicable |

REST is an architectural style and OpenAPI alone does not prove conformance. Credential issuance uses POST /auth/tokens, and revocation uses DELETE /auth/tokens/current; these use standard method semantics without embedding procedure names.

## 7. Normative references / design rationale
- Roy Fielding, REST chapter: https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm
- HTTP Semantics RFC 9110: https://www.rfc-editor.org/rfc/rfc9110.html
- HTTP Caching RFC 9111: https://www.rfc-editor.org/rfc/rfc9111.html
- PATCH RFC 5789: https://www.rfc-editor.org/rfc/rfc5789.html
- JSON Merge Patch RFC 7396: https://www.rfc-editor.org/rfc/rfc7396.html
- RFC 9457 Problem Details: https://www.rfc-editor.org/rfc/rfc9457.html
- OWASP API Security Top 10: https://owasp.org/API-Security/editions/2023/en/0x11-t10/
- OpenAPI 3.1.1: https://spec.openapis.org/oas/v3.1.1.html

The project-specific field names, filters, pagination, URL layout, media-type format, token timing and business resource rules are proposed conventions, not universal REST requirements.
