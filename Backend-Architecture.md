# Online Shop — backend architecture

The backend uses TypeScript, Node.js, Express, Prisma ORM and PostgreSQL. Swagger UI is the manual API client. Registration, sign-in, token refresh, profile reads, profile updates, logout and account closure are implemented. The remaining modules describe the planned architecture.

## One Express application, six modules

| Module | Responsibility |
|---|---|
| identity | Registration, profiles, sign-in, token refresh and revocation |
| shops | Shop creation, ownership checks and design |
| catalog | Products, variants, categories and stock rules |
| cart | Cart lines, current prices, availability and versioning |
| orders | Checkout, shop orders, purchase snapshots and fulfillment |
| payments | Payment attempts and coordination of updates after successful payment |

Organize modules around business operations. For example, a single Checkout use case creates the Order, ShopOrders and OrderItems. These three tables do not require separate controllers.

## Proposed directory structure

```text
prisma/
  schema.prisma
  migrations/
src/
  server.ts                  # Database connection and HTTP server lifecycle
  app.ts                     # Express, middleware, routes and error handling
  bootstrap.ts               # Dependency construction and injection
  infrastructure/
    prisma/                  # Prisma client and transaction implementation
  shared/
    http/                    # Authentication, validation and API responses
  modules/
    identity/
    shops/
    catalog/
    cart/
    orders/
    payments/
      http/                  # Routes, controllers and DTOs
      application/           # PayOrder and required interfaces
      domain/                # Payment rules
      infrastructure/        # Prisma queries and FakePaymentSimulator
```

Create directories as each module needs them.

## Layer responsibilities

- **HTTP** handles Express requests and responses according to the [OpenAPI contract](openapi.yaml). It reads input and maps results to DTOs and HTTP status codes. Shared middleware translates business errors into Problem Details.
- **Application** coordinates individual operations. PayOrder determines which steps must succeed together and receives its dependencies through its constructor.
- **Domain** enforces business rules independently of Express and PostgreSQL. For instance, a paid order cannot be paid again.
- **Infrastructure** implements Prisma queries and payment simulation. Narrow interfaces describe what each use case needs. Avoid a shared CRUD base class across all models.

## Authentication

`SessionController` validates the grant and calls `IssueTokens`. Credential grants verify the password with Argon2id and create a session. Refresh grants replace both hashes and deadlines in one conditional update. A second request using the previous refresh token cannot match that row.

`OpaqueTokens` generates independent 32-byte random values. PostgreSQL stores only SHA-256 digests. `GetCurrentUser` resolves the bearer token to an active user. `RevokeSession` deletes only the matching session. Expired credentials fail lookup even if the row remains.

## Account closure

`CloseAccount` requires the current authenticated profile and its matching validator. The database transaction locks the user, session and owned shops, checks for active shops and unresolved buyer or seller orders, sets `users.deleted_at` and removes all sessions. Unpaid orders and undelivered shop orders block closure. Sign-in checks that the user is still active under a row lock before creating a session. Future checkout and shop activation operations must recheck active ownership under compatible locks.

## Planned payment flow

`POST /api/v1/orders/{orderId}/payments` requires a bearer token and an `Idempotency-Key`. The server reads the amount from the order. The request has no body.

1. Middleware authenticates the buyer. PaymentController validates the order ID and key, then passes `buyerId`, `orderId` and `key` to PayOrder.
2. PayOrder starts a transaction. The Prisma adapter binds all reads, writes and locks to the same connection.
3. Find and lock the order using a query scoped to the buyer. Replay the saved response for an identical completed request before checking whether the order is already paid. A new key on a paid order produces HTTP 409.
4. Lock the selected variants in consistent ID order. Check the payment state and all quantities while holding the locks. Insufficient stock leaves every quantity unchanged.
5. On simulated success, reduce stock, record a `succeeded` attempt and mark the order `paid`. On a simulated decline, record a `failed` attempt and leave the order `unpaid`. An unexpected database error rolls back the entire transaction.
6. Store the replay result in the same transaction. After commit, respond with HTTP 201 and the created Payment. A new attempt requires a new key.

## Prisma and PostgreSQL

[schema.sql](database/schema.sql) documents the database design. The initial migration includes check constraints, indexes, composite foreign keys, the generated column and triggers. Apply the migration only once. Do not run the standalone schema on a migrated database.

Storage for idempotent responses remains an open design decision.

## Development conventions

Follow [AGENTS.md](AGENTS.md). Use Swagger UI for manual API requests. The project excludes automated tests.
