# From cart to delivery

[Architecture](Backend-Architecture.md) · [Swagger walkthrough](../guides/Swagger-Guide.md) · [Database constraints](../database/README.md)

## One checkout across two shops

Suppose a buyer selects two lines and leaves a third for later. All amounts are integer USD cents.

| Shop | Cart line | Quantity | Unit price | Selected amount |
|---|---|---:|---:|---:|
| A | T-shirt | 2 | 2,500 | 5,000 |
| B | Book | 1 | 1,200 | 1,200 |
| A | Cap | 1 | 900 | — |

The cart initially shows four units and a total of 7,100. Checkout creates one order for **6,200** ($62.00), two shop orders and two immutable item snapshots. The cap stays in the cart. Neither shop has lost stock yet.

If the shirt price changes tomorrow, the order still costs 6,200. If only one shirt remains before payment, the whole payment is rejected. The book stays in stock too.

## Request sequence

Each write below commits separately. The buyer can leave between checkout and payment. The diagram follows new requests with fresh keys.

```mermaid
sequenceDiagram
    actor B as Buyer
    participant C as Cart
    participant O as Orders
    participant P as Payments
    participant DB as PostgreSQL
    actor S as Seller
    B->>C: Read cart and items
    C->>DB: Read current offers
    C-->>B: Version and line IDs
    B->>O: Checkout selected IDs with version
    O->>DB: Lock cart and offers, verify version
    O->>DB: Save order, shop orders, items and replay, remove selected lines
    O-->>B: 201 pending / unpaid
    B->>P: Pay order with a new key
    P->>DB: Lock order, check publication and stock
    alt Offer unavailable
        P-->>B: 409, no payment attempt
    else Simulator declines
        P->>DB: Save failed attempt and replay
        P-->>B: 201 failed
    else Simulator succeeds
        P->>DB: Reduce stock, mark paid, save attempt and replay
        P-->>B: 201 succeeded
        loop Each shop advances one step at a time
            S->>O: Update own shop order with If-Match
            O->>DB: Check paid state and save next step
            O-->>S: 200 with new ETag
        end
    end
```

## Three different checks

| Value | What it protects | How to obtain it |
|---|---|---|
| `If-Match` | An edit to one representation | Copy the quoted ETag from the target GET. Use the management view for shop and catalog edits. |
| `cart_version` | The buyer’s view of the whole cart at checkout | Read `data.version` from `GET /users/me/cart`. Even a change to an unselected line can invalidate the version. |
| `Idempotency-Key` | A single logical write across retries | Generate a distinct key for each addition, checkout or payment attempt. Preserve it if the response is lost. |

[Checkout](../../src/modules/orders/application/checkout.ts) accepts 1–100 distinct cart item IDs. The version covers cart ID, sorted line IDs, variant IDs, quantities, current prices and availability. The server checks selected lines and sums amounts with bigint arithmetic before conversion to safe JSON integers.

## What happens on retry

| POST target under `/api/v1` | Scope in addition to the key | Replay window |
|---|---|---|
| `/users/me/cart/items` | Cart, with variant and quantity checked | 24 hours |
| `/orders` | Buyer and target, with version and ordered list of IDs checked | 24 hours |
| `/orders/{orderId}/payments` | Buyer and specific order payment target, empty body | 7 days |

- **Lost response** — repeat the identical request with the same key. The saved result can describe an earlier state. Use GET for current state.
- **Concurrent duplicate** — wait for `Retry-After` on the in-flight 409 and retry unchanged.
- **Changed payload** — reusing a retained key with different input returns 409. Keep checkout item IDs in the same order on retry.
- **Business conflict** — results such as a stale cart or insufficient stock can also be saved. Resolve the conflict, refresh the affected resource and use a fresh key.
- **Expired key** — check current history before sending another request. Replay is no longer guaranteed.

## Payment and inventory

[PayOrder](../../src/modules/payments/application/pay-order.ts) checks the paid state before invoking the simulator. The [payment repository](../../src/modules/payments/infrastructure/prisma-payment-repository.ts) locks the buyer’s order, sums required quantities per variant and locks shops, products and variants in that order. Checkout uses shared variant locks. Payment uses exclusive row locks on variants. Both acquire locks in ID order within each group.

| New request outcome | HTTP | Payment row | Order and inventory |
|---|---|---|---|
| Already paid | 409 | None added | Remains paid, no further deduction |
| Inactive shop or product, archived variant, insufficient stock | 409 | None added | Remains unpaid, stock unchanged |
| Simulated decline | 201 | `failed` | Remains unpaid, stock unchanged |
| Simulated success | 201 | `succeeded` | Paid, all quantities deducted once |

A 201 indicates that an attempt was created. Read its status to determine the outcome. Unexpected database errors roll back the whole transaction. A partial unique index permits at most one success per order.

## Fulfillment

After payment, each seller advances only their own shop order. Each arrow requires a separate PATCH with the current shop order ETag.

```mermaid
flowchart LR
    A[pending] --> B[confirmed] --> C[processing] --> D[shipped] --> E[delivered]
    style E fill:#dcf4f0,stroke:#066960,color:#135248
```

The [aggregate function](../../src/modules/orders/domain/order.ts) derives the buyer’s order status independently of payment.

| Shop order states | Buyer sees |
|---|---|
| All pending | `pending` |
| All confirmed | `confirmed` |
| All delivered | `completed` |
| Some delivered, others unfinished | `partially_completed` |
| Any other combination, including all shipped | `processing` |

In the example, delivery of the shirt alone yields `partially_completed`. Delivery of the book completes the order. The cap has no effect on fulfillment.
