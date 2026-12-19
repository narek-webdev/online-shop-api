# Online Shop API — Documentation

A design-first, multi-shop e-commerce REST API specification. This is an educational API contract, not a running backend.

- [Swagger UI](./index.html) — OpenAPI 3.1.1: 63 operations, 36 URI paths.
- [UML diagrams](./uml/index.html) — class and logical component views.
- [OpenAPI specification](./openapi.yaml)
- [Design review](./Online-Shop-API-Design-Review.md)
- [Editable PlantUML source](./uml/Online-Shop-UML.puml)

## Publish with GitHub Pages

1. Create a **public** GitHub repository named `online-shop-api`.
2. Upload or commit all files and folders from this project to the repository root on the `main` branch. Ensure that `index.html`, `openapi.yaml`, `.nojekyll`, `uml/` and `assets/` are at the root, not inside another enclosing folder.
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

## Local preview

From the repository root, run:

```sh
python3 -m http.server 8080
```

Then visit `http://localhost:8080/` for Swagger or `http://localhost:8080/uml/` for UML. Opening the file directly with a `file://` URL may block Swagger's YAML fetch.

## Scope

- Documentation and conceptual architecture only.
- Local, vendored Swagger UI 5.36.0 is included; no CDN or build step is required. Its license and notice are in `assets/swagger/`.
- Try it out is disabled intentionally because the OpenAPI server address is a placeholder.
- No actual provider integration, database, backend implementation, or deployed API endpoint.
- Anyone can view a published Pages site; do not include private credentials or actual customer data.
