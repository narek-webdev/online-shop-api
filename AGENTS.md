# Online Shop API — instructions for AI agents

These rules apply throughout the repository, including small changes.

## Documentation language

**Write all project documentation and all Markdown files in English.** This includes agent instructions, READMEs, design notes, OpenAPI and Swagger descriptions, and diagram labels. Use English when creating or updating documentation, regardless of the language used in conversation. Preserve code identifiers and literal user data.

## Scope and tooling

- Build the backend only. Use Node.js, Express 5, strict TypeScript, ESM, Prisma ORM and PostgreSQL. Do not add a separate frontend.
- **Do not add or run automated tests** unless the user explicitly changes this decision. This includes unit, integration and end-to-end tests, SQL test scripts, fixtures, test databases, runners, coverage and CI test jobs. Do not restore Vitest, Supertest or `npm test`.
- Keep Swagger UI for manual API requests. Use `npm run typecheck` and `npm run build` for compilation checks. Retain Zod validation, authorization checks, PostgreSQL constraints and `/health` as runtime safeguards.

## Architecture

Use one Express application and one PostgreSQL database. Organize code by business capability under `src/modules/<module>/`. Create files only when a use case needs them.

| Module | Responsibility |
|---|---|
| identity | Registration, profiles, authentication and tokens |
| shops | Shop management, ownership and design |
| catalog | Products, categories, variants and inventory |
| cart | Cart lines, current prices and cart versions |
| orders | Checkout, shop orders, purchase snapshots and fulfillment |
| payments | Local payment simulation and payment attempts |

### Layer boundaries

| Directory | Responsibility |
|---|---|
| `http/` | Routes, middleware, Zod, controllers, DTOs and HTTP responses. Controllers call use cases. Keep Prisma queries and business rules out of this layer. |
| `application/` | Give each independent business operation a use case class with an `execute()` method. Define narrow interfaces, coordinate steps and set transaction boundaries here. |
| `domain/` | Entities, value types, valid state transitions and business errors. Keep rules independent of HTTP and persistence. |
| `infrastructure/` | Prisma repositories, password hashing and adapters for external libraries. Implement the interfaces defined by the application layer. |

Keep Express, Prisma Client, HTTP DTOs and concrete repository imports out of `application` and `domain`. Communicate across modules through public application contracts. Never call another module’s controller or internal Prisma implementation directly.

## OOP and SOLID

- **Single responsibility** — separate HTTP handling, business operations and persistence into focused classes.
- **Open/closed** — extend replaceable behavior through a new implementation of a narrow interface. Select the implementation in `src/bootstrap.ts`.
- **Liskov substitution** — interchangeable implementations must agree on missing results, error semantics and side effects.
- **Interface segregation** — expose only what the consumer needs. Registration needs `UserWriter.createWithCart`. Avoid generic CRUD base classes for every table.
- **Dependency inversion** — inject dependencies through `private readonly` constructor parameters. Never construct a Prisma client, repository or hasher inside a use case.
- Encapsulate state changes in methods that enforce entity invariants. Prefer composition. Simple DTOs and pure mappings do not require classes.

Follow the existing registration flow from [UserController](src/modules/identity/http/user-controller.ts) to [RegisterUser](src/modules/identity/application/register-user.ts). The use case depends on `UserWriter` and `PasswordHasher`. [bootstrap.ts](src/bootstrap.ts) supplies [PrismaUserRepository](src/modules/identity/infrastructure/prisma-user-repository.ts) and [ArgonPasswordHasher](src/modules/identity/infrastructure/argon-password-hasher.ts).

## Adding an operation

1. Read the operation in [openapi.yaml](openapi.yaml). The full contract includes planned features. Check [app.ts](src/app.ts) for implemented routes.
2. Define the business rules and use case, then implement the required interfaces. Use `kebab-case.ts` filenames, PascalCase classes, camelCase TypeScript fields and `.js` extensions for local imports.
3. Wire dependencies in [bootstrap.ts](src/bootstrap.ts) and register routes and middleware in [app.ts](src/app.ts). Keep [server.ts](src/server.ts) focused on the HTTP server and database connection lifecycle.
4. Map DTOs to snake_case API fields at the HTTP boundary. Preserve `/api/v1`, the `data/links/actions` envelope, pagination and header requirements. Use [problem.ts](src/shared/http/problem.ts) for errors. Never expose passwords, hashes or internal error details.
5. Add the implemented operation to the [live Swagger contract](src/shared/http/swagger.ts). Keep the full design contract available separately. Document behavior changes in English.

## Data integrity

- Reuse the shared Prisma client. Preserve PostgreSQL constraints, triggers and indexes in new migrations. Never rewrite applied migrations or run `docs/database/schema.sql` on a migrated database.
- Derive identity from authentication. Check ownership and nested resource IDs on every request. Link products and categories within the same shop through `product_categories`.
- Use integer USD cents. Calculate prices and totals on the server. Check numeric bounds before converting Prisma BigInt values to JSON numbers.
- Create the user and cart atomically. Checkout creates one Order, one ShopOrder per shop and immutable OrderItem snapshots. Leave inventory unchanged at checkout.
- Decrement inventory only upon successful simulated payment. Use one transaction and one connection for locks, payment records, order state and stock changes. Preserve `Idempotency-Key` replay semantics.
- Keep real payment integrations, cancellations, returns and refunds out of scope.

For details, see [Backend Architecture](docs/architecture/Backend-Architecture.md), [Technical Design](docs/architecture/Technical-Design.md) and [PostgreSQL](docs/database/README.md).
