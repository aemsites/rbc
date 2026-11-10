// What Adobe's EDS Cloudflare worker (adobe/aem-cloudflare-prod-worker) does for every request,
// so fronting EDS with this worker changes nothing for pages nobody personalizes.

const MEDIA = /\/media_[0-9a-f]{40,}[/a-zA-Z0-9_-]*\.[0-9a-z]+$/;
const RUM = /\/\.(rum|optel)\//;
const KEPT = { media: ['format', 'height', 'optimize', 'width'], json: ['limit', 'offset', 'sheet'] };

/** A response that ends the request before it reaches EDS, or null. */
export function edgeRule(request, url) {
  // `wrangler dev` serves on a port, so local testing keeps it
  if (url.port && url.hostname !== 'localhost') {
    const to = new URL(url);
    to.port = '';
    return new Response(`Moved permanently to ${to.href}`, { status: 301, headers: { location: to.href } });
  }
  if (url.pathname.startsWith('/drafts/')) return new Response('Not Found', { status: 404 });
  if (RUM.test(url.pathname) && !['GET', 'POST', 'OPTIONS'].includes(request.method)) {
    return new Response('Method Not Allowed', { status: 405 });
  }
  return null;
}

/** The path and query EDS sees: media and JSON keep the parameters that change them, pages none. */
export function originPath(url) {
  const kind = (MEDIA.test(url.pathname) && 'media') || (url.pathname.endsWith('.json') && 'json');
  const params = new URLSearchParams([...url.searchParams]
    .filter(([key]) => KEPT[kind]?.includes(key)));
  params.sort();
  const search = params.toString();
  return `${url.pathname}${search ? `?${search}` : ''}`;
}

export function originHeaders(url, env, tagType) {
  return {
    'x-forwarded-host': url.host,
    'x-byo-cdn-type': tagType,
    ...(env.PUSH_INVALIDATION !== 'disabled' && { 'x-push-invalidation': 'enabled' }),
    ...(env.ORIGIN_AUTHENTICATION && { authorization: `token ${env.ORIGIN_AUTHENTICATION}` }),
  };
}

/** EDS's response as Adobe's worker hands it on; production also drops EDS's `noindex`. */
export function finish(res, url, { production }) {
  const out = new Response(res.body, res);
  const location = out.headers.get('location');
  if (out.status === 301 && url.search && location && !location.includes('?')) {
    out.headers.set('location', `${location}${url.search}`);
  }
  // a cached nonce in a 304's CSP would no longer match the page
  if (out.status === 304) out.headers.delete('content-security-policy');
  out.headers.delete('age');
  if (production) out.headers.delete('x-robots-tag');
  return out;
}
