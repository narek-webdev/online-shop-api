# Publish the static API reference

[Back to setup](README.md)

## Publish with GitHub Pages

1. For a public preview, use a separate documentation repository named `online-shop-api`.
2. Publish only the static documentation files (index.html, openapi.yaml, .nojekyll, Online-Shop-API-Design-Review.md, uml/ and assets/). Keep .env and .local private. GitHub Pages cannot run Express.
3. In the repository, go to **Settings → Pages**.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**, select **main** and **/ (root)**, then save.
5. Wait until GitHub reports the Pages deployment is ready. The exact URL appears in the Pages settings.

Replace `USERNAME` with your GitHub username below:

- Swagger: `https://USERNAME.github.io/online-shop-api/`
- Architecture and UML views: `https://USERNAME.github.io/online-shop-api/uml/`
- Backend map: `https://USERNAME.github.io/online-shop-api/uml/architecture.svg`
- Class diagram section: `https://USERNAME.github.io/online-shop-api/uml/#class-diagram`
- Component diagram section: `https://USERNAME.github.io/online-shop-api/uml/#component-diagram`
- Full-resolution class image: `https://USERNAME.github.io/online-shop-api/uml/Online-Shop-UML-Class-Diagram.png`
- Full-resolution component image: `https://USERNAME.github.io/online-shop-api/uml/Online-Shop-UML-Component-Diagram.png`
- Raw OpenAPI: `https://USERNAME.github.io/online-shop-api/openapi.yaml`

[GitHub Pages publishing documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
