# PostgreSQL data model

[Architecture](../architecture/Backend-Architecture.md) · [Purchase sequence](../architecture/Technical-Design.md) · [Prisma models](../../prisma/schema.prisma) · [SQL reference](schema.sql)

## Relationships

The diagram covers all 16 application tables. Read each edge from parent to child. A double bar means exactly one, a circle and bar mean zero or one, and a circle and fork mean zero or more. The database permits a user without a cart and a shop without a design. The application creates each pair together.

```mermaid
erDiagram
    direction LR
    users ||--o{ auth_sessions : authenticates
    users ||--o{ purchase_replays : retries
    users ||--o| carts : owns
    carts ||--o{ cart_additions : remembers
    carts ||--o{ cart_items : contains
    users ||--o{ shops : owns
    shops ||--o| shop_designs : configures
    shops ||--o{ categories : defines
    shops ||--o{ products : lists
    categories ||--o{ product_categories : groups
    products ||--o{ product_categories : joins
    products ||--o{ product_variants : offers
    product_variants ||--o{ cart_items : prices
    users ||--o{ orders : places
    orders ||--o{ payments : records
    orders ||--o{ shop_orders : splits
    shops ||--o{ shop_orders : fulfills
    shop_orders ||--o{ order_items : contains
    product_variants ||--o{ order_items : supplies
```

The [original column diagram](erd.png) and its [Graphviz source](erd.dot) cover the 13 commerce tables. The three supporting tables store authentication sessions and replay results.

## Schema changes

Run `npm run db:deploy` against the configured database. The [migration history](../../prisma/migrations) starts with the commerce schema, then adds `auth_sessions`, `cart_additions` and `purchase_replays`. Keep applied migrations intact. Use [schema.sql](schema.sql) as a standalone reference only. Never apply it on top of migrations.

## Schema conventions

- PostgreSQL generates UUIDs with `gen_random_uuid()` to match OpenAPI. The shop design and product-category junction use existing identifiers.
- Store timestamps as `timestamptz` and expose them in UTC. Both timestamps default to `now()` on insert. A trigger refreshes `updated_at` on mutable rows. The junction table has no timestamps.
- `usd_cents` restricts bigint values to 0–9007199254740991. Store $19.99 as `1999`. Validate sums and products before serializing API responses. A PostgreSQL driver may return bigint as text.
- `url_slug` allows up to 100 lowercase ASCII letters, digits and separating hyphens. `hex_color` stores `#RRGGBB`. CHECK constraints limit status values.
- All foreign keys use `ON UPDATE RESTRICT`. Keep identifiers stable. `ON DELETE` actions apply to physical deletion only. Archiving leaves the relationships intact.

## Tables and relationships

| Table | Purpose and constraints |
|---|---|
| users | Stores name, surname, email and password_hash. Email is unique across active accounts regardless of case. Set deleted_at when closing an account. |
| auth_sessions | Each login creates a session linked to an active user. Unique token hashes support lookup and rotation. Logout deletes the session. |
| shops | owner_id references users. Shops start inactive. Slugs are globally unique among unarchived shops. |
| shop_designs | shop_id is both PK and FK. Create the default light theme in the shop creation transaction. Separate columns allow database validation of colors and sizes. |
| categories | Slugs are unique within each shop. Detach all products before deleting a category. |
| products | Products start as drafts. Slugs are unique among unarchived products within each shop. An ordered text[] holds up to ten image URLs. |
| product_categories | The PK is (product_id, category_id). Two composite FKs share shop_id to prevent cross-shop links. A reverse index supports product lookups by category. |
| product_variants | Stores SKU, JSONB attributes, price and stock from 0 to 999999. Active SKUs are unique per shop and active attribute sets per product. archived_at preserves historical references. |
| carts | A unique user_id allows at most one cart per user. Registration creates the user and cart together. |
| cart_additions | A cart and a case-sensitive key identify the result of an add request for 24 hours. The record survives line removal. Expired records are cleared on the next add for that cart. |
| cart_items | Each (cart_id, variant_id) pair is unique. Quantity ranges from 1 to 999. The variant supplies the price, product and shop. |
| purchase_replays | The buyer, method and target, and case-sensitive key identify a checkout or payment result. The saved payload detects conflicting retries. |
| orders | Stores the buyer, checkout total and payment status, initially unpaid. Shop orders determine aggregate fulfillment status. |
| shop_orders | Each (order_id, shop_id) pair has at most one shop order. Stores the subtotal and fulfillment status, initially pending. |
| order_items | Captures title, attributes, quantity and price at checkout. Composite FKs enforce shop and variant consistency. PostgreSQL generates total_amount as unit_price × qty. Updates and deletions are prohibited. |
| payments | Each attempt is immutable. A composite FK requires the full order amount. A partial unique index allows multiple failed attempts and at most one successful payment. |

Physical deletion cascades along users → auth_sessions, users → purchase_replays, users → carts → cart_items, carts → cart_additions, shops → shop_designs and products → product_categories. All other relationships use RESTRICT. Deleting a shop cannot erase order history.

## Values computed at read time

| API field | Source |
|---|---|
| Product.min_price | Lowest price among unarchived variants, or null when none exist. |
| ProductVariant.is_available | Active shop and product, unarchived variant and positive stock. A product is available if any variant qualifies. |
| CartItem.unit_price, amount, is_available | Current variant price, price × quantity, and availability with enough stock for the requested quantity. |
| Cart.items_count, total_amount | Sums of quantities and line amounts respectively. Both are zero for an empty cart. |
| Cart.version | Application-generated version based on the cart ID, ordered line IDs, variant IDs, quantities, prices and availability. A price change can leave carts.updated_at unchanged. |
| Order.status | All delivered → completed. Some delivered → partially_completed. All pending or all confirmed → the corresponding state. Otherwise → processing. |

## Application responsibilities

1. **Registration and catalog** — create each pair atomically, including user and cart, shop and design, and product and initial variant. Keep at least one unarchived variant on each active product. Validate email, unique HTTPS image URLs, and JSON attribute types and counts. The unique attribute index uses an MD5 digest of the JSONB text to bound index size. A digest collision could cause distinct attribute sets to be rejected.
2. **Checkout** — recompute cart_version and verify ownership of selected lines. Create orders, shop_orders and order_items in one transaction. Reconcile line amounts, subtotals and the order total, then remove the selected cart lines. Leave stock unchanged.
3. **Payment** — lock the order, then shops, products and variants in consistent ID order within each group. Check availability and quantities. On simulated success, decrement stock, record the successful payment and update payment_status in one transaction. A deferred trigger verifies the paid state against successful payments at commit. The application handles stock changes. Roll back on insufficient stock and respond with HTTP 409.
4. **Fulfillment** — verify shop ownership, paid status and the next allowed transition in pending → confirmed → processing → shipped → delivered. Refresh the parent timestamp when a child change affects the parent’s API representation.
5. **Replay storage** — checkout and payment results are stored in purchase_replays in the transaction that performs the operation. Retention is 24 hours for checkout and seven days for payments. Expired results are removed on a subsequent purchase request by the same buyer.
