window.addEventListener('load', () => {
  const live = document.body.dataset.mode === 'live';
  const preview = new URLSearchParams(location.search).has('preview');
  if (live) {
    document.querySelector('.notice').innerHTML = preview
      ? 'Full design contract · Read only · <a href="/">Test implemented endpoints</a>'
      : 'Local API · Try POST /users with test data · <a href="/?preview">View full design contract</a>';
  }
  window.ui = SwaggerUIBundle({
    url: live && !preview ? '/live.json' : './openapi.yaml',
    dom_id: '#swagger-ui',
    deepLinking: true,
    docExpansion: 'list',
    defaultModelsExpandDepth: -1,
    defaultModelExpandDepth: 1,
    displayOperationId: true,
    displayRequestDuration: false,
    filter: true,
    supportedSubmitMethods: live && !preview
      ? ['get', 'post', 'put', 'patch', 'delete']
      : [],
    tryItOutEnabled: false,
    persistAuthorization: false,
    validatorUrl: null,
    presets: [SwaggerUIBundle.presets.apis],
    layout: 'BaseLayout'
  });
});
