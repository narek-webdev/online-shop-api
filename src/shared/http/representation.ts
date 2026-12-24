export const mediaType = 'application/vnd.online-shop.v1+json';

export function link(rel: string, path: string) {
  return { rel, href: '/api/v1' + path, type: mediaType };
}
