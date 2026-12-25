# Online Shop API

**A multi-vendor REST API for buying from several shops in one checkout.** Each seller fulfills their share independently. A successful simulated payment updates stock across all shops in a single PostgreSQL transaction.

![Node.js](https://img.shields.io/badge/Node.js-22.12%2B-317542?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-303846?logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-344766?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![OpenAPI](https://img.shields.io/badge/OpenAPI-3.1.1-176b61?logo=swagger&logoColor=white)

[**Browse Swagger UI ↗**](https://narek-webdev.github.io/online-shop-api/) · [Run locally](#first-setup) · [Architecture](#system-architecture) · [Database ERD](docs/database/README.md#relationships) · [API reference](docs/api/Online-Shop-API-Design-Review.md)

| API operations | Resource paths | Business modules | Application tables |
|:---:|:---:|:---:|:---:|
| **53** | **30** | **6** | **16** |

The hosted Swagger preview is read-only. [Run the API locally](#first-setup) to send requests, sign in and simulate payments.

## What happens during a purchase?

A buyer selects two shirts from one shop and a book from another. A cap stays in the cart.

1. **Cart** — the buyer reviews current prices and availability. The cart version captures the full set of lines.
2. **Checkout** — the server saves one order, two shop orders and the selected item snapshots. Stock is still available to other buyers.
3. **Payment** — the server checks stock again. If only one shirt remains, neither shop loses inventory. On success, both shops’ stock changes commit together.
4. **Fulfillment** — each seller advances their own shipment. The buyer sees `partially_completed` after the first delivery and `completed` after the second.

[Follow the transaction sequence](docs/architecture/Technical-Design.md) · [Try the buyer and seller walkthrough](docs/guides/Swagger-Guide.md)

## System architecture

One Express application runs six modules. Identity handles accounts and rotating tokens. Shops and Catalog manage storefront settings, categories and variants. Cart, Orders and Payments coordinate purchases through a shared PostgreSQL database.

[![Requests pass through Express to six modules that share Prisma and PostgreSQL](docs/diagrams/architecture.svg)](docs/architecture/Backend-Architecture.md)

[Explore the UML diagrams ↗](https://narek-webdev.github.io/online-shop-api/uml/) · [Trace a checkout in the code](docs/architecture/Backend-Architecture.md#follow-a-checkout-request)

## Engineering decisions

| Decision | Why it matters |
|---|---|
| Modular monolith | One database transaction can cover multiple shops. The modules deploy together and share the database schema. |
| Constructor injection | [Bootstrap](src/bootstrap.ts) supplies repositories and the payment simulator. Use cases depend on narrow interfaces. |
| Integer USD cents | The server calculates totals with bigint arithmetic and checks bounds before returning JSON numbers. |
| Immutable order items | A later change to a title, price or variant leaves the purchase history intact. |
| Ordered locks and a unique index | [Payment](src/modules/payments/infrastructure/prisma-payment-repository.ts) locks inventory before updating it. PostgreSQL allows only one successful attempt per order. |
| Separate concurrency controls | ETags protect edits, cart versions detect stale checkout data and idempotency keys allow a client to retry a lost response. |

## Project structure

```text
src/
  server.ts       HTTP and database lifecycle
  bootstrap.ts    Dependency construction
  app.ts          Express middleware and routing
  modules/        identity, shops, catalog, cart, orders, payments
  shared/         HTTP conventions, pagination and transaction helpers
prisma/           Data model and migration history
docs/             Architecture, database, diagrams, API guides and site assets
openapi.yaml      Full API contract
```

## Documentation

| I want to… | Start here |
|---|---|
| Understand how the modules connect | [Backend architecture](docs/architecture/Backend-Architecture.md) · [Full-size map](docs/diagrams/architecture.svg) |
| Follow a purchase across two shops | [Worked example, transactions and state changes](docs/architecture/Technical-Design.md) |
| Send requests as a buyer and seller | [Swagger walkthrough](docs/guides/Swagger-Guide.md) |
| Look up a route, header or permission | [API reference](docs/api/Online-Shop-API-Design-Review.md) · [OpenAPI 3.1.1](openapi.yaml) |
| Trace tables, keys and constraints | [Database relationships](docs/database/README.md) · [Prisma schema](prisma/schema.prisma) |
| Change the backend or publish the reference | [Repository conventions](AGENTS.md) · [Static documentation](docs/guides/Static-Docs.md) |

## First setup

Use Node.js 22.12 or newer and npm. Run commands from the repository root. The server reads Swagger assets from this directory even after compilation.

**1. Start PostgreSQL.** For the bundled database, run these commands in one terminal and wait for the ready message.

```sh
npm ci
npm run db:local
```

The helper creates `.env` on first use and keeps the database in `.local/postgres` on `127.0.0.1:55432`. Keep the generated password with that cluster. Keep both paths private.

For an existing PostgreSQL server, run `npm ci`, set `DATABASE_URL` in `.env` using [.env.example](.env.example) and skip `db:local`. Use a dedicated database.

**2. Generate the client and apply migrations.** Leave PostgreSQL running and use another terminal.

```sh
npm run db:generate
npm run db:deploy
```

Use migrations for all schema changes. Never run `docs/database/schema.sql` on a migrated database.

**3. Start development.** If you started the standalone database helper, stop it with Ctrl+C first. Leave external PostgreSQL running.

```sh
npm run dev
```

This is also the daily startup command. It starts the local database when needed, the API watcher and [Prisma Studio](http://127.0.0.1:5555/). Ctrl+C stops the processes it started. If Studio was already open, check which database it uses. Run `npm run dev:api` for the watcher alone. Neither command applies migrations.

## Local endpoints

| URL | Purpose |
|---|---|
| [Swagger UI](http://127.0.0.1:3000/) | Send requests against the local API |
| [Discovery](http://127.0.0.1:3000/api/v1/) | Find links and actions for the current caller |
| [Live contract](http://127.0.0.1:3000/live.json) | Route selection and problem examples from [swagger.ts](src/shared/http/swagger.ts) |
| [Design preview](http://127.0.0.1:3000/?preview) | Read-only view of the full YAML contract |
| [Architecture and UML](http://127.0.0.1:3000/uml/) | Open or download diagrams |
| [Health](http://127.0.0.1:3000/health) | HTTP liveness only. Startup separately connects to PostgreSQL and reads the users table |

## Configuration and build

[Environment validation](src/config/env.ts) runs at startup. Restart after changing settings.

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | Required PostgreSQL connection URL |
| `PORT` | Defaults to `3000`. The server binds to `127.0.0.1` |
| `CURSOR_SECRET` | Optional, at least 32 characters. Use one stable secret across processes to preserve pagination links across restarts |
| `PAYMENT_SIMULATION` | Defaults to `succeeded`. Set to `failed` to record a simulated decline |

Run `npm run typecheck` for strict TypeScript checks and `npm run build` to regenerate Prisma Client and compile to `dist/`. With the database running and the API port free, use `npm start` to serve the build.

## Scope

The API uses integer USD cents. It accepts no card data and makes no external charges. Fulfillment tracks status only. Delivery addresses, carrier tracking, cancellations, returns, refunds, password recovery and a storefront are outside this implementation.
