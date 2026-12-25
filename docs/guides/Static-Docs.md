# Publishing the API reference

[Project overview](../../README.md) · [Deployment workflow](../../.github/workflows/pages.yml) · [Workflow runs](https://github.com/narek-webdev/online-shop-api/actions/workflows/pages.yml)

The [hosted Swagger UI](https://narek-webdev.github.io/online-shop-api/) displays the full OpenAPI contract with request submission disabled. For authenticated requests, follow the [local walkthrough](Swagger-Guide.md).

## Deployment

GitHub Pages uses **GitHub Actions** as its source under **Settings → Pages**. A push to `main` packages the files below and deploys them to the `github-pages` environment. The workflow can also be run manually from Actions.

| Source | Public path |
|---|---|
| `docs/site/index.html` and `docs/site/assets/` | [Swagger UI](https://narek-webdev.github.io/online-shop-api/) and its assets |
| `docs/diagrams/` | [Architecture and UML](https://narek-webdev.github.io/online-shop-api/uml/) |
| `openapi.yaml` | [OpenAPI YAML](https://narek-webdev.github.io/online-shop-api/openapi.yaml) |
| `docs/api/Online-Shop-API-Design-Review.md` | [Downloadable reference](https://narek-webdev.github.io/online-shop-api/Online-Shop-API-Design-Review.md) |

The package job copies only these files into `_site`. Keep secrets and local data out of the repository and published directories. The deployment job receives the Pages and identity token permissions. It does not need PostgreSQL or application credentials.

## Maintaining both views

Keep links relative to the published directory so they work under the repository prefix. [Express](../../src/shared/http/swagger.ts) serves the same files at matching paths on localhost. It switches the HTML to live mode and provides `/live.json`. The static site always uses `openapi.yaml`.

If publication fails, inspect the package and deploy jobs in Actions. Confirm the Pages source and deployment branch permissions, then rerun the workflow. To restore a previous version, revert the relevant documentation change on `main` and publish again.
