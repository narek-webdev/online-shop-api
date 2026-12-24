# Online Shop API — Documentation

TypeScript, Express 5, Prisma 6 and PostgreSQL. The first working slice implements public discovery and registration with an empty cart. The full design also describes future features.

## Run locally

Use Node.js 24 and npm from the repository root. In the first terminal run

```sh
npm ci
npm run db:local
```

Wait for the ready message and leave that terminal open. The development helper starts a private PostgreSQL cluster on 127.0.0.1:55432, persists it in .local/postgres and creates .env with a generated password on first run. Keep .env with the local cluster. If using an existing PostgreSQL server instead, skip db:local and set DATABASE_URL in .env using .env.example and a dedicated empty database.

In another terminal run

```sh
npm run db:generate
npm run db:deploy
npm run dev
```

Open [Swagger UI](http://127.0.0.1:3000/) and try **Users → POST /users → Try it out → Execute** with disposable test data. A new account gets 201, repeating the email gets 409. Passwords are hashed with Argon2id. Sign-in and GET /users/me are pending.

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
