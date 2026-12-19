# Online Shop API — Design Review v1.0
**Status:** Proposed contract, pending user approval · **Scope:** API design only · **Date:** 2026-12-19

This document is the review source for a future OpenAPI 3.1.1 YAML. No database schema, server implementation, provider integration, or running endpoint is included. Endpoint authorization, state transitions and calculated fields are **contract requirements**, not claims of implemented behavior.

## 1. Confirmed requirements and design decisions
- An authenticated user can buy from any shop and own multiple shops. A shop has exactly one owner; no platform admin, additional shop members or global role.
- Products belong to one shop; variants have separate prices and stock; categories are shop-specific and products can have multiple categories within their shop.
- One user cart can contain multiple shops. Checkout creates an Order containing one ShopOrder per participating shop. Cancellation, returns and refunds are supported. A payment can be attempted multiple times.
- Provider enum: stripe, paypal, ameriabank. No provider capabilities or merchant settlement agreements are assumed verified.
- Shop design is a JSON configuration singleton, not a collection of independently managed UI components.

**Proposed refinements to the baseline for review:** use a default variant for every product; one currency per checkout (cart may hold several); separate cancellation and return resources; model refund requests under shop orders so an owner cannot act on another shop's payment data; use opaque provider references and externally hosted payment flows; use /users/me/cart consistently with user-scoped resources; no general user directory. Prefer PATCH over implementing redundant PUT for every resource; support PUT for the complete design singleton. Use a resource-oriented token endpoint (credential and refresh grants), with current token revocation rather than separate RPC login/logout routes. No deletion of immutable order/payment history. Shop/product removal is archival where necessary; pre-existing orders retain their snapshots. Orders and payment attempts have separate lifecycle statuses. These are design choices, not previously confirmed requirements.

## 2. Global API conventions
Base: https://api.example.com/api/v1 (placeholder host). All IDs are UUID strings except the design singleton identified by shop_id, opaque cursors/versions/provider refs, and fixed alias me. URI segments use kebab-case; JSON fields use snake_case. All persistent resource representations include read-only id, created_at, updated_at (UTC RFC 3339 date-time), except ShopDesign which has shop_id instead of id. Derived status/total fields update timestamps when their visible representation changes.

Strings are UTF-8. Money = nonnegative safe JSON integer in the ISO 4217 currency's minor units (not floating point) plus a currency code; quantity is an integer. Positive quantities 1–999, money amounts 0–9007199254740991; provider/payment-specific constraints are not claimed. UUID path parameters required. Timestamp formats, finite bounds, enums, required properties and read-only/write-only flags go into OpenAPI.

Success representations, excluding 204/304, use proposed custom media type application/vnd.online-shop.v1+json. Its contract is documented below; it is not an existing standard. Request bodies use application/json for creation, application/merge-patch+json for PATCH (null only clears explicitly nullable fields), and application/json for PUT replacement. Errors use application/problem+json. Accept may specify the success type or */*; unsupported acceptable types produce 406. Unsupported request types produce 415. No body on GET, HEAD, 204 or 304. HTTPS required.

### 2.1 Envelopes and runtime hypermedia
Single response: { "data": <resource>, "links": [...], "actions": [...] }.
Collection response: { "data": [<resourceWithControls>...], "links": [...], "actions": [...], "page": {"limit":20,"next_cursor":null} }. Each item includes its own links/actions, not necessarily the whole single envelope. API root returns links to public catalog and user entry points; authenticated root also exposes current user's cart/orders/shops. Links: {rel, href, type}; actions: {rel, href, method, content_type, fields, headers}. fields describe writable input names, types, required flags and enum choices; headers describe required non-secret header names and their semantics. Clients understand this media type and relation vocabulary in advance, but discover target URIs and current availability at runtime. Absolute HTTPS or origin-relative hrefs are allowed. hrefs identify exact targets, never untrusted redirected credential destinations.

Required relations: self, collection, next, previous (only when supported), shop, product, variants, categories, cart, items, orders, shop-orders, payments, returns, refunds, design, profile. Action rels: create, update, replace, archive, add-item, remove-item, checkout, cancel, initiate-payment, retry-payment, request-return, revoke-token, approve-return, reject-return, receive-return, complete-return, refund, advance-fulfillment. Links/actions appear only when authorized and valid for current resource state. A client must not interpret absent affordances as authorization for arbitrary guessed URLs; server independently verifies each request. No hard-coded provider navigation beyond approved action/link targets.

Example (pending shop order, buyer):
```json
{
  "data": {"id":"59f16047-f943-4ba2-8c98-a6cb436ab45d","status":"pending"},
  "links":[{"rel":"self","href":"/api/v1/shop-orders/59f16047-f943-4ba2-8c98-a6cb436ab45d","type":"application/vnd.online-shop.v1+json"}],
  "actions":[{"rel":"cancel","href":"/api/v1/shop-orders/59f16047-f943-4ba2-8c98-a6cb436ab45d/cancellations","method":"POST","content_type":"application/json","fields":[{"name":"reason","type":"string","required":true}],"headers":[{"name":"Idempotency-Key","required":true}]}]
}
```
Example data abbreviated; full representations follow section 3. OpenAPI link objects document relationships but are not a substitute for runtime hypermedia.

### 2.2 Pagination, filtering and sorting
All listed collection GETs accept limit (1–100, default 20), cursor (opaque, optional), sort (route-specific allowlist). Stable sorting includes id tie-breaker. Default is created_at descending except cart items (created_at ascending) and links to next carry existing filters. Cursor is bound to query and viewer; invalid or mismatched cursor = 400. No guaranteed total count. Filter values: query parameter strings, exact enum membership, repeated category_id (OR), search max 120 chars. Products: shop_id, category_id where applicable, q, currency, min_price, max_price, is_available; min/max require currency, compare any eligible variant and must satisfy min <= max. Shops: q, currency. Orders/shop-orders/payments/returns/refunds/cancellations: status, created_from, created_to (RFC 3339; from inclusive/to exclusive), where relevant. Variants: is_available. Categories: q. Sort products by created_at, title, min_price (currency required); shops by created_at/title; categories by created_at/name; other collections by created_at. Unknown filters/sort options = 400.

### 2.3 Authentication and access
Bearer access token in Authorization header. No authentication credentials in query parameters. The term grant describes an application-specific credential issuance contract (not OAuth password grant). Token issuance receives credentials via HTTPS JSON body, response no-store. No server-side conversational session required; token/account/revocation validity may be checked as resource state. No token lifetimes or claims are asserted implemented; proposed access expiry 15 min, refresh expiry 30 days with rotation. Login/refresh errors avoid user enumeration. Explicit access checks: buyer ownership for orders/cart; single shop owner and shop-scoped IDs for merchant routes; both for shared suborders, but seller response excludes unrelated shop data or buyer email/address unless explicitly needed. Never authorize by client-supplied user_id/owner_id/price. Public reads show active shops, active products and their variants/categories only. Owner-only management listings use view=manage (auth required); private responses never enter shared cache. Inaccessible object IDs return 404 consistently; a known route with a clearly insufficient role may return 403. No password, token, raw card credentials, bank keys or confidential provider data in resource responses. Allowlist writable fields; reject unknown/read-only properties with 422. Rate limit token issuance and state-changing operations; 429 + Retry-After.

### 2.4 Caching, concurrency and retry policy
Anonymous catalog GETs and public design: Cache-Control: public, max-age=60, Vary: Accept; ETag plus If-None-Match supports 304. Cart/orders/identity/payment/management and all authenticated responses: Cache-Control: private, no-store. Mutable individual resources use strong ETag on GET (even no-store responses can convey validators for an immediate update). PUT/PATCH/DELETE require If-Match of that exact target resource (owner-management GET supplies the validator for its writable representation; token revocation is exempt): absent = 428, mismatch = 412. No If-Match of an unrelated resource. Successful update returns current ETag. Conditional GET applies to public entries; invalidation of cached representations must be addressed by deployment and documented freshness is a maximum staleness tolerance, not guaranteed real-time stock.

POST order/payment/cancellation/return/refund requests and cart item addition require Idempotency-Key (opaque case-sensitive string 1–128 chars). Scope is authenticated actor + method + target + key. Match same request body and critical headers; replay original status, body and Location. Same key with different request = 409; in-flight duplicate = 409 with retry guidance. Proposed retention 24h, for payment/refund 7 days; no promises outside retention and provider reconciliation is still required. PUT/DELETE retain intended idempotent effect even if later response codes differ. PATCH operations replace specified properties rather than incrementing values, and require ETags; protocol does not make PATCH inherently idempotent.

### 2.5 Error and response rules
- 200 read/update; 201 resource created + Location + representation; 204 successful delete/revocation without content; 304 only conditional GET preserving relevant cache headers; 202 only if explicitly modeled deferred acceptance (not needed for creation of an immediately visible pending resource).
- Common errors: 400 syntax/query/header malformed; 401 invalid/missing credentials on protected requests + WWW-Authenticate: Bearer; 403 forbidden; 404 absent/inaccessible target; 405 unsupported method + Allow; 406 representation not acceptable; 409 state conflict/duplicate/conflicting idempotency reuse; 412 stale If-Match; 415 content type; 422 valid JSON but invalid field or instruction; 428 missing required precondition; 429 rate limit + Retry-After; 500 unexpected; 502/503/504 dependency/service failures where appropriate. No stack traces.
- Problem schema (RFC 9457): type (URI), title, status, detail, instance (URI), code (stable application extension), errors (optional array of {pointer, code, message}). Example: 409 order-not-payable; 422 validation-error; 412 stale-representation. Status in body must agree with HTTP status; type URI identifies stable problem semantics.

## 3. Representation catalog and state
All fields listed here are response data unless explicitly write-only. Common fields from section 2 omitted for brevity. IDs are read-only relationships unless named in a request schema. Limits: name/title 1–120, description 0–2000, slug 1–100 lowercase URL-safe, reason 1–500, email valid format max 254. Actively used slug unique in its scope (shop globally, products/categories per shop). Public representations omit confidential fields listed below.

| Schema | Fields beyond common | State / interpretation |
|---|---|---|
| UserPrivate | name, surname, email | Only self. Password never returned. |
| Shop | owner_id (owner-view only), title, description, slug, currency, status | active, inactive, archived (terminal); public only active. |
| ShopDesign | shop_id, theme_type, font_family, font_size, primary_color, background_color, text_color, button_color, button_text_color, button_border_radius, card_background_color, card_border_radius | theme_type light/dark; colors #RRGGBB, font 8–72 px, radius 0–64 px; font_family max 100; initial default design proposed. |
| Product | shop_id, title, description, slug, images (HTTPS URI array max 10), category_ids (UUID unique array max 50), status, is_available, min_price, currency | draft, active, archived; read-only availability derived from saleable variant + public product/shop; min_price nullable when no variants. |
| ProductVariant | product_id, sku (owner view only, 1–80), attributes (object string keys to string values max 20), price, currency, qty (owner view only), is_available | qty 0–999999; availability derived from qty > 0 and publication state; price currency follows shop. |
| Category | shop_id, name, slug, description | Flat collection, no nested hierarchy assumed. |
| Cart | user_id, items_count, totals [{amount,currency}], version (opaque checkout precondition) | Authenticated user singleton, items separate; totals provisional and calculated. |
| CartItem | cart_id, product_id, variant_id, shop_id, qty, unit_price, amount, currency, is_available | Price/availability can change; client sends only variant and qty. Unique variant per cart; POST duplicate variant = 409, PATCH quantity is absolute. |
| Order | user_id, status, total_amount, currency, payment_status | Aggregate status derived from shop orders: pending, confirmed, processing, partially_completed, completed, partially_cancelled, cancelled; payment_status unpaid, pending, paid, partially_refunded, refunded. |
| ShopOrder | order_id, shop_id, status, subtotal, currency | pending, confirmed, processing, shipped, delivered, cancelled. Merchant view only its own subtotal. |
| OrderItem | shop_order_id, product_id, variant_id, product_title, variant_attributes, qty, unit_price, total_amount, currency | Immutable sale snapshot; unavailable/deleted source product doesn't alter history. |
| Payment | order_id, amount, currency, provider, status, checkout_url (nullable), expires_at (nullable) | stripe/paypal/ameriabank; pending, processing, succeeded, failed, cancelled; checkout_url only buyer, confidential provider refs not exposed. |
| Refund | shop_order_id, amount, currency, reason, status, payment_id (buyer view only), return_id (nullable) | pending, succeeded, failed; amount bound to successful allocated payment and shop scope. |
| Return | shop_order_id, user_id (buyer view only), items [{order_item_id,qty}], reason, status | requested, approved, rejected, received, completed. |
| Cancellation | shop_order_id (nullable for whole-order request), order_id, reason, status | pending, succeeded, rejected; an order-level request has one outcome per participating shop-order in read-only results [{shop_order_id,status}]. |

Global schema requirements: timestamps required, fields listed non-null unless marked nullable. Owner-only/buyer-only fields are not required in other views; separate public/owner and buyer/merchant schemas avoid leaking fields. All calculated totals and states not explicitly writable are read-only. Cart/variant availability flags are informational, not a guarantee of checkout success.

### 3.1 Request schemas
| Schema | Writable fields and requirements |
|---|---|
| RegisterInput | name, surname, email, password (required; writeOnly, 12–128 characters); no role or owner_id. |
| TokenGrantInput | oneOf: grant_type=credentials with email/password; grant_type=refresh_token with refresh_token. Password and refresh_token writeOnly. No mixed fields. |
| UserPatch | name, surname, email optional, at least one; email change verification policy is a proposed future decision. |
| ShopCreate | title, slug, currency required; description optional; owner derived. Initially inactive. |
| ShopPatch | title, slug, description, status (active/inactive only). Currency immutable after creation; archive via DELETE. |
| DesignReplace | all design fields required (not metadata). DesignPatch same fields optional, at least one. |
| ProductCreate | title, slug required, description/images/category_ids optional; status defaults draft; initial_variant: VariantCreate required. |
| ProductPatch | title, slug, description, images, category_ids, status (draft/active only) optional. |
| VariantCreate | sku, attributes, price, qty required; currency inherited. VariantPatch same fields optional. |
| CategoryCreate | name, slug required; description optional. CategoryPatch same fields optional. |
| CartItemCreate | variant_id, qty required. CartItemPatch: qty required; zero not allowed, use DELETE. |
| OrderCreate | cart_version, currency, item_ids (unique nonempty cart item UUID list, max 100) required; all items match selected currency. No client prices. |
| PaymentCreate | provider required; amount and currency computed by order, no payment credentials/URLs. |
| FulfillmentPatch | status required, one allowed next transition. |
| CancellationCreate | reason required. |
| ReturnCreate | items (nonempty unique order_item_id + qty array), reason required. |
| ReturnPatch | status required; allowed merchant transition only. |
| RefundCreate | amount positive, reason required; return_id optional; currency/order/payment allocation resolved by target scope, no arbitrary payment_id from merchant. |

PATCH requires at least one allowed field and rejects null for non-nullable fields. Categories/product/variant relations validated against shop ownership. Owner deletion or archival of last variant is refused (409) while product is saleable. No nested responses with unbounded arrays; items are subcollections except bounded attributes, category references, photos, return items and totals.

## 4. Endpoint inventory — proposed API contract
Every row inherits common errors and response headers from section 2; relevant domain-specific errors are listed in the last column. Location points to an accessible GET URI. All GET collections use section 2.2 parameters when applicable; single GETs take only path IDs and allowed view. Public GETs use public cache policy; auth routes use private policy. All mutations follow the global precondition/idempotency rules. U = authenticated user, O = owner of target shop, B = buyer of target order, P = public, M = merchant owner of relevant shop order. Owner management GETs use view=manage to reveal draft/archived objects; any public GET without manage returns public fields. Tags appear in headings.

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
| GET | /shops | P | pagination, q, currency | 200 Shop[] (public) | — |
| POST | /shops | U | ShopCreate | 201 Shop (owner) | 409 slug conflict |
| GET | /shops/{shopId} | P/O | view | 200 Shop | 404 nonpublic without manage |
| PATCH | /shops/{shopId} | O | ShopPatch | 200 Shop (owner) | 409 slug or state conflict |
| DELETE | /shops/{shopId} | O | — | 204 | 409 unresolved orders/returns |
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
| GET | /users/me/cart | U | — | 200 Cart | — |
| GET | /users/me/cart/items | U | pagination | 200 CartItem[] | — |
| POST | /users/me/cart/items | U | CartItemCreate | 201 CartItem | 409 duplicate/unavailable |
| GET | /users/me/cart/items/{itemId} | U | — | 200 CartItem | — |
| PATCH | /users/me/cart/items/{itemId} | U | CartItemPatch | 200 CartItem | 409 stock/availability |
| DELETE | /users/me/cart/items/{itemId} | U | — | 204 | — |
| GET | /orders | U | status, date filters | 200 own Order[] | — |
| POST | /orders | U | OrderCreate | 201 Order | 409 stale cart version, availability or currency mismatch |
| GET | /orders/{orderId} | B | — | 200 Order | — |
| GET | /orders/{orderId}/shop-orders | B | status, date filters | 200 ShopOrder[] | — |
| GET | /shops/{shopId}/orders | M | status, date filters | 200 ShopOrder[] (merchant view) | — |
| GET | /shop-orders/{shopOrderId} | B/M | — | 200 ShopOrder | — |
| PATCH | /shop-orders/{shopOrderId} | M | FulfillmentPatch | 200 ShopOrder | 409 invalid transition / unpaid fulfillment |
| GET | /shop-orders/{shopOrderId}/items | B/M | pagination | 200 OrderItem[] | — |
| POST | /orders/{orderId}/cancellations | B | CancellationCreate | 201 Cancellation | 409 no cancellable suborders |
| POST | /shop-orders/{shopOrderId}/cancellations | B | CancellationCreate | 201 Cancellation | 409 invalid state |
| GET | /orders/{orderId}/cancellations | B | status, date filters | 200 Cancellation[] | — |
| GET | /shop-orders/{shopOrderId}/cancellations | B/M | status, date filters | 200 scoped Cancellation[] | merchant sees only its outcome |
| GET | /cancellations/{cancellationId} | B/M scoped | — | 200 Cancellation | merchant allowed only single-shop cancellation; global result buyer only |
| POST | /orders/{orderId}/payments | B | PaymentCreate | 201 Payment | 409 not payable / outstanding attempt |
| GET | /orders/{orderId}/payments | B | status, date filters | 200 Payment[] | — |
| GET | /payments/{paymentId} | B | — | 200 Payment | — |
| POST | /shop-orders/{shopOrderId}/returns | B | ReturnCreate | 201 Return | 409 unavailable quantity / ineligible status |
| GET | /shop-orders/{shopOrderId}/returns | B/M | status, date filters | 200 Return[] | — |
| GET | /returns/{returnId} | B/M | — | 200 Return | — |
| PATCH | /returns/{returnId} | M | ReturnPatch | 200 Return | 409 invalid transition |
| POST | /shop-orders/{shopOrderId}/refunds | M | RefundCreate | 201 Refund | 409 amount/eligibility/over-refund |
| GET | /shop-orders/{shopOrderId}/refunds | B/M | status, date filters | 200 Refund[] | — |
| GET | /orders/{orderId}/refunds | B | status, date filters | 200 Refund[] | — |
| GET | /refunds/{refundId} | B/M | — | 200 Refund | — |

TokenPair schema: access_token, refresh_token (both secrets only returned at issuance), token_type=Bearer, expires_in (seconds), refresh_expires_in (seconds). Location for POST /users = /users/me, interpreted with the new user's subsequent credential; creation response itself is no-store. No access token is issued by registration. Locations for other creates: /shops/{id}, /products/{id}, /variants/{id}, /categories/{id}, /users/me/cart/items/{id}, /orders/{id}, /cancellations/{id}, /payments/{id}, /returns/{id}, /refunds/{id}. No Location required for token grants because secret credentials are issued rather than exposed as dereferenceable public resources. The token response includes a revoke action for the current access grant. The token contract is application-specific, not a claim of OAuth conformance.

## 5. Critical cross-resource contract decisions
1. **Checkout:** selected cart items of one currency only; cart_version binds quoted cart contents and price/availability snapshot. If a relevant value changed, 409 with refreshed cart link; no partial order creation on failure. Successful order contains one ShopOrder per shop, immutable items; selected items removed from cart. Stock reservation duration/fulfillment policy still to be agreed; availability checks do not represent real-time guarantees.
2. **Fulfillment:** pending → confirmed → processing → shipped → delivered. No direct client setting of buyer identity, aggregate Order state, total or payment status. Aggregate precedence: all cancelled → cancelled; all delivered → completed; a mixture containing cancelled → partially_cancelled; any delivered with remaining nonterminal shops → partially_completed; all pending → pending; all nonterminal confirmed with none advancing → confirmed; otherwise processing. Use the individual ShopOrders to distinguish combined outcomes; the independent payment_status tracks financial progress. Seller cannot fulfill an unpaid order. Cancel before shipment only (buyer-requested); order-level cancellation may have per-shop outcomes. Merchant cannot cancel using arbitrary status PATCH; separate merchant cancellation policy not included. Paid cancellations may yield refund eligibility, not automatic proof that money returned.
3. **Payment:** initiation creates a readable pending Payment even if external completion asynchronous; 201 not 202. Return external checkout_url only if provider flow offers it (otherwise null); client polls resource. Provider status changes are server-controlled, never asserted by browser; callbacks/webhooks and payout/settlement contracts excluded. One outstanding attempt and one successful full order payment; retries after failed/cancelled attempts. Amount computed from order not from client. No charging/capture/refund provider behavior guaranteed by this design. Cancel unpaid order invalidates payable state; handling a late provider success must eventually be specified.
4. **Returns:** buyer requests quantities for delivered order items up to remaining returnable quantity; merchant approves/rejects, marks received, then completed; no buyer may self-approve. Return and refund deliberately independent; a completed return is not necessarily a successful refund.
5. **Refunds:** merchant scoped to shop order and its allocated share of paid order; only eligible cancellation/return; sum pending+succeeded refunds cannot exceed refundable allocation. Provider-specific fee, payout, exchange rates, taxes, delivery fee, return window and merchant settlement excluded from this educational contract. No card numbers or raw bank credentials accepted.
6. **Archive:** deleting a shop/product removes from active catalog but preserves order snapshots and readable history for authorized parties; account deletion blocked until unresolved commerce is resolved. Category delete is refused while assigned. Inactive shop is also not public. DELETE replay may return 404, while intended removal remains unchanged.
7. **Addresses/shipping:** status-based fulfillment is in scope; delivery addresses, shipment tracking and physical delivery contracts are intentionally deferred, so this is not yet a complete real-world checkout platform. Email verification, password reset/change and account recovery also deferred.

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

REST is an architectural style and OpenAPI alone does not prove conformance. Credential issuance uses POST /auth/tokens, and revocation uses DELETE /auth/tokens/current; these use standard method semantics without embedding procedure names. No implementation is requested.

## 7. Review checklist / decisions to approve
- Default variant (price and stock only on variants); owner-only exact stock field; shop currency immutable.
- UUID, UTC timestamps, snake_case, cursor pagination, custom media type and runtime hypermedia.
- Self-only user routes, /users/me/cart singleton, no global role/user list, public vs management view, archive strategy.
- Separate single-currency checkout per currency; one full successful payment, one pending attempt; shop-owner scoped refunds; cancellation/return as resources.
- Product PUT and Shop PUT are omitted in favor of PATCH; full PUT design replacement kept as a meaningful example. No mandatory need to expose every HTTP method.
- Additional security/account and actual provider/infrastructure integration requirements deferred; all provider names are contract enum values only.
- Required Idempotency-Key retention and conditional mutation policy; 60s public cache; proposed quantity bounds and status enums.
- Decide before final YAML: resource-oriented token routes (rather than the earlier login/refresh/logout draft); whether delivery addresses, password change, and shipment resource should enter educational scope.
- Following approval: generate OpenAPI 3.1.1 YAML with reusable components/security/headers, per-operation examples and response codes; lint path params, references, schema examples, duplicated operation IDs, security defaults and response bodies. Validate in available tooling; distinguish structural validation from actual Swagger UI render. No backend implementation.

## 8. Normative references / design rationale
- Roy Fielding, REST chapter: https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm
- HTTP Semantics RFC 9110: https://www.rfc-editor.org/rfc/rfc9110.html
- HTTP Caching RFC 9111: https://www.rfc-editor.org/rfc/rfc9111.html
- PATCH RFC 5789: https://www.rfc-editor.org/rfc/rfc5789.html
- JSON Merge Patch RFC 7396: https://www.rfc-editor.org/rfc/rfc7396.html
- RFC 9457 Problem Details: https://www.rfc-editor.org/rfc/rfc9457.html
- OWASP API Security Top 10: https://owasp.org/API-Security/editions/2023/en/0x11-t10/
- OpenAPI 3.1.1: https://spec.openapis.org/oas/v3.1.1.html

The project-specific field names, filters, pagination, URL layout, media-type format, token timing and business resource rules are proposed conventions, not universal REST requirements.
