# Online Shop — PostgreSQL data model

[Original commerce ERD](erd.png) · [Graphviz source](erd.dot) · [Tables and constraints](schema.sql)

![The 13 shop tables, their columns and relationships](erd.png)

**Reading the diagram** — PK denotes a primary key, FK a foreign key and UQ a unique column. A circle means zero, a bar means one and a fork means many. A question mark marks a nullable column. The SQL file lists all composite keys and partial indexes.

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
| auth_sessions | Each login creates a session linked to an active user. Unique token hashes support lookup and rotation. Logout deletes the session. This additional table is outside the original diagram. |
| shops | owner_id references users. Shops start inactive. Slugs are globally unique among unarchived shops. |
| shop_designs | shop_id is both PK and FK. Create the default light theme in the shop creation transaction. Separate columns allow database validation of colors and sizes. |
| categories | Slugs are unique within each shop. Detach all products before deleting a category. |
| products | Products start as drafts. Slugs are unique among unarchived products within each shop. An ordered text[] holds up to ten image URLs. |
| product_categories | The PK is (product_id, category_id). Two composite FKs share shop_id to prevent cross-shop links. A reverse index supports product lookups by category. |
| product_variants | Stores SKU, JSONB attributes, price and stock from 0 to 999999. Active SKUs are unique per shop and active attribute sets per product. archived_at preserves historical references. |
| carts | A unique user_id allows at most one cart per user. Registration creates the user and cart together. |
| cart_items | Each (cart_id, variant_id) pair is unique. Quantity ranges from 1 to 999. The variant supplies the price, product and shop. |
| orders | Stores the buyer, checkout total and payment status, initially unpaid. Shop orders determine aggregate fulfillment status. |
| shop_orders | Each (order_id, shop_id) pair has at most one shop order. Stores the subtotal and fulfillment status, initially pending. |
| order_items | Captures title, attributes, quantity and price at checkout. Composite FKs enforce shop and variant consistency. PostgreSQL generates total_amount as unit_price × qty. Updates and deletions are prohibited. |
| payments | Each attempt is immutable. A composite FK requires the full order amount. A partial unique index allows multiple failed attempts and at most one successful payment. |

Physical deletion cascades along users → carts → cart_items, shops → shop_designs and products → product_categories. All other relationships use RESTRICT. Deleting a shop cannot erase order history.

## Values computed at read time

| API field | Source |
|---|---|
| Product.min_price | Lowest price among unarchived variants, or null when none exist. |
| ProductVariant.is_available | Active shop and product, unarchived variant and positive stock. A product is available if any variant qualifies. |
| CartItem.unit_price, amount, is_available | Current variant price, price × quantity, and availability with enough stock for the requested quantity. |
| Cart.items_count, total_amount | Proposed sums of quantities and line amounts respectively. Both are zero for an empty cart. |
| Cart.version | Application-generated version based on ordered line IDs, quantities, prices and availability. A price change can leave carts.updated_at unchanged. |
| Order.status | All delivered → completed. Some delivered → partially_completed. All pending or all confirmed → the corresponding state. Otherwise → processing. |

## Application responsibilities

1. **Registration and catalog** — create each pair atomically, including user and cart, shop and design, and product and initial variant. Protect the last saleable variant. Validate email, unique HTTPS image URLs, and JSON attribute types and counts. The unique attribute index uses an MD5 digest of the JSONB text to bound index size. A digest collision could cause distinct attribute sets to be rejected.
2. **Checkout** — recompute cart_version and verify ownership of selected lines. Create orders, shop_orders and order_items in one transaction. Reconcile line amounts, subtotals and the order total, then remove the selected cart lines. Leave stock unchanged.
3. **Payment** — lock the order, then lock variants in consistent ID order. Check availability and quantities. On simulated success, decrement stock, record the successful payment and update payment_status in one transaction. A deferred trigger verifies the paid state against successful payments at commit. The application handles stock changes. Roll back on insufficient stock and respond with HTTP 409.
4. **Fulfillment** — verify shop ownership, paid status and the next allowed transition in pending → confirmed → processing → shipped → delivered. Refresh the parent timestamp when a child change affects the parent’s API representation.
5. **Pending infrastructure decisions** — storage of Idempotency-Key responses and database privileges still need design work. The unique payment index prevents a second successful payment. Replaying the original HTTP response requires separate storage.
