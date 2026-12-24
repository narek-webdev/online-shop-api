# Online Shop API — Documentation

TypeScript, Express 5, Prisma 6 and PostgreSQL. The API implements discovery, registration with an empty cart, sign-in, token refresh, profile reads, profile updates, logout and account closure. The full design also describes future features.

## Run locally

For daily development, run this command from the repository root with Node.js 24 and npm.

```sh
npm run dev
```

The command waits for local PostgreSQL, then starts the API watcher and [Prisma Studio](http://127.0.0.1:5555/). Press Ctrl+C once to stop all services started by this command. PostgreSQL and Studio instances already running on their ports stay open. If Studio was already open, verify that it points to this project. Use `npm run dev:api` to run only the API watcher.

### First setup

In the first terminal run

```sh
npm ci
npm run db:local
```

Wait for the ready message and leave that terminal open. The development helper starts a private PostgreSQL cluster on 127.0.0.1:55432, persists it in .local/postgres and creates .env with a generated password on first run. Keep .env with the local cluster. If using an existing PostgreSQL server instead, skip db:local and set DATABASE_URL in .env using .env.example and a dedicated empty database.

In another terminal run

```sh
npm run db:generate
npm run db:deploy
```

Stop the standalone local database with Ctrl+C in the first terminal, then run `npm run dev`. For an external database, leave it running. The dev command does not apply migrations.

Open [Swagger UI](http://127.0.0.1:3000/) and try **Users → POST /users → Try it out → Execute** with disposable test data. A new account gets 201, repeating the email gets 409. Passwords are hashed with Argon2id.

### Sign in with Swagger UI

1. Open **Authentication → POST /auth/tokens** and choose the credentials example. Enter the registered email and password. The response contains an access token valid for 15 minutes and a refresh token valid for 30 days.
2. Click **Authorize** and paste only the access token. Run **GET /users/me** to read your profile.
3. To renew the session, choose the refresh example in **POST /auth/tokens** and supply the refresh token. Both old tokens expire immediately. Replace the access token in **Authorize** and keep the new refresh token for the next renewal.
4. Run **DELETE /auth/tokens/current** to sign out of this session. The response is 204. Other sessions remain active. Clearing Swagger authorization alone only removes the token from the UI.

### Edit your profile in Swagger UI

While signed in, run **GET /users/me**. Copy the response **ETag** including its quotes into **If-Match** on **PATCH /users/me**. Send only the fields you want to change using `application/merge-patch+json`, for example `{"name":"Ani"}`. Keep the ETag from the successful response for your next edit. If another client saved changes first, a 412 response means you should read the latest profile and review your changes before retrying.

### Close an account

**DELETE /users/me** closes the signed-in account on every device. Use **DELETE /auth/tokens/current** for a single logout. To close a disposable account in Swagger, copy the latest quoted ETag from **GET /users/me** into **If-Match** and send no body. A 204 response means the account is closed. The user row and order history remain. A new registration with the same email creates a separate account.

- [Health](http://127.0.0.1:3000/health) checks the HTTP process.
- [Discovery](http://127.0.0.1:3000/api/v1/) lists implemented public actions.
- [Live OpenAPI](http://127.0.0.1:3000/live.json) contains the working operations. [Full preview](http://127.0.0.1:3000/?preview) is read-only.

## Build and architecture

Read [AGENTS.md](AGENTS.md) before making changes. Use Swagger UI for manual API requests. This project intentionally excludes automated testing.

Run `npm run typecheck` and `npm run build`. Use `npm start` to serve the build. Stop the dev server before launching another server on the same port.

Use Prisma migrations for the application database. The initial migration includes the custom PostgreSQL constraints and triggers from database/schema.sql. Do not run that SQL again on a migrated database.

## Design documents

- [Swagger UI](./index.html) — OpenAPI 3.1.1: 53 operations, 30 URI paths.
- [Backend architecture](Backend-Architecture.md) — Express modules, OOP, SOLID and Prisma transaction boundaries.
- [PostgreSQL design](./database/README.md) — [ERD](./database/erd.png) and [schema](./database/schema.sql).
- [UML diagrams](./uml/index.html) — class and logical component views.
- [OpenAPI specification](./openapi.yaml)
- [Design review](./Online-Shop-API-Design-Review.md)
- [Editable PlantUML source](./uml/Online-Shop-UML.puml)

## Publish with GitHub Pages

1. Create a **public** GitHub repository named `online-shop-api`.
2. Publish only the static documentation files (index.html, openapi.yaml, .nojekyll, Online-Shop-API-Design-Review.md, uml/ and assets/). Keep .env and .local private. GitHub Pages cannot run Express.
3. In the repository, go to **Settings → Pages**.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**, select **main** and **/ (root)**, then save.
5. Wait until GitHub reports the Pages deployment is ready. The exact URL appears in the Pages settings.

Replace `USERNAME` with your GitHub username below:

- Swagger: `https://USERNAME.github.io/online-shop-api/`
- Both UML views: `https://USERNAME.github.io/online-shop-api/uml/`
- Class diagram section: `https://USERNAME.github.io/online-shop-api/uml/#class-diagram`
- Component diagram section: `https://USERNAME.github.io/online-shop-api/uml/#component-diagram`
- Full-resolution class image: `https://USERNAME.github.io/online-shop-api/uml/Online-Shop-UML-Class-Diagram.png`
- Full-resolution component image: `https://USERNAME.github.io/online-shop-api/uml/Online-Shop-UML-Component-Diagram.png`
- Raw OpenAPI: `https://USERNAME.github.io/online-shop-api/openapi.yaml`

Official instructions: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
