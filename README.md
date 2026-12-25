# Online Shop API

A buyer can check out items from several shops in one order. Each seller fulfills only their share. Checkout saves prices and quantities. Stock changes only when the simulated payment succeeds for the entire order.

**Node.js · Express 5 · TypeScript · Prisma 6 · PostgreSQL**

One backend, six business modules, 53 API operations across 30 paths. Swagger UI is the manual client.

[![Requests pass through Express to six modules that share Prisma and PostgreSQL](uml/architecture.svg)](Backend-Architecture.md)

## Documentation

| I want to… | Start here |
|---|---|
| Understand how the modules connect | [Backend architecture](Backend-Architecture.md) · [Full-size map](uml/architecture.svg) |
| Follow a purchase across two shops | [Worked example, transactions and state changes](Technical-Design.md) |
| Send requests as a buyer and seller | [Swagger walkthrough](Swagger-Guide.md) |
| Look up a route, header or permission | [API reference](Online-Shop-API-Design-Review.md) · [OpenAPI 3.1.1](openapi.yaml) |
| Trace tables, keys and constraints | [Database relationships](database/README.md) · [Prisma schema](prisma/schema.prisma) |
| Change the backend or publish the reference | [Repository conventions](AGENTS.md) · [Static documentation](Static-Docs.md) |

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

Use migrations for all schema changes. Never run `database/schema.sql` on a migrated database.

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
