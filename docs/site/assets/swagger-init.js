window.addEventListener('load', () => {
  const live = document.body.dataset.mode === 'live';
  const preview = new URLSearchParams(location.search).has('preview');
  if (live) {
    document.querySelector('.notice').innerHTML = preview
      ? 'Full design contract · Read only · <a href="/">Test implemented endpoints</a>'
      : 'Local API · Sign in to authorize this tab automatically · <a href="/?preview">View full design contract</a>';
  }
  window.ui = SwaggerUIBundle({
    url: live && !preview ? '/live.json' : './openapi.yaml',
    dom_id: '#swagger-ui',
    deepLinking: true,
    docExpansion: 'none',
    operationsSorter: (a, b) =>
      a.getIn(['operation', 'x-display-order']) - b.getIn(['operation', 'x-display-order']),
    defaultModelsExpandDepth: -1,
    defaultModelExpandDepth: 1,
    displayOperationId: false,
    displayRequestDuration: false,
    filter: true,
    supportedSubmitMethods: live && !preview
      ? ['get', 'post', 'put', 'patch', 'delete']
      : [],
    tryItOutEnabled: false,
    persistAuthorization: false,
    responseInterceptor(response) {
      if (!live || preview || !response.url) return response;
      const url = new URL(response.url, location.href);
      if (url.origin !== location.origin) return response;
      if (url.pathname === '/api/v1/auth/tokens' && response.status === 200) {
        const token = response.obj?.data?.access_token;
        if (token) window.ui.preauthorizeApiKey('bearerAuth', token);
      }
      if (response.status === 204 && ['/api/v1/auth/tokens/current', '/api/v1/users/me'].includes(url.pathname)) {
        window.ui.authActions.logout(['bearerAuth']);
      }
      return response;
    },
    validatorUrl: null,
    presets: [SwaggerUIBundle.presets.apis],
    layout: 'BaseLayout'
  });
});
