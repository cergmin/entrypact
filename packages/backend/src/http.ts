import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http';
import sirv from 'sirv';
import type { browserSecurity } from '@backend/browser-security';
import { entryPage, staticPath } from '@common/entry-page';
import { resolveLocale } from '@common/locale';

type CheckDatabase = () => Promise<unknown>;
type Protection = ReturnType<typeof browserSecurity>;
type Api = (request: IncomingMessage, path: string, browserId?: string) => Promise<Response | null>;

async function handleApi(request: IncomingMessage, response: ServerResponse, path: string, checkDatabase: CheckDatabase, api?: Api, protection?: Protection) {
  response.setHeader('Cache-Control', 'no-store');
  const { origin, cookie } = request.headers;
  const site = request.headers['sec-fetch-site'];
  const firstParty = protection && (!origin || origin === protection.origin)
    && (!site || site === 'none' || site === 'same-origin')
    && path !== '/api/ready' && path !== '/api/forward-auth' && !path.startsWith('/api/auth/');
  const browser = firstParty ? protection.read(cookie) : null;
  const rotate = () => {
    if (firstParty) response.appendHeader('Set-Cookie', browser?.renew() ?? protection.issue());
  };
  if (request.method === 'GET' && (path === '/api' || path === '/api/')) {
    rotate();
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ service: 'EntryPact' }));
    return;
  }

  if (request.method === 'GET' && path === '/api/ready') {
    try {
      await checkDatabase();
      response.writeHead(204).end();
    }
    catch {
      response.writeHead(503).end();
    }
    return;
  }

  const result = await api?.(request, path, browser?.id);
  if (result) {
    for (const [name, value] of result.headers) {
      if (name !== 'set-cookie' && name !== 'cache-control') response.setHeader(name, value);
    }
    const cookies = result.headers.getSetCookie();
    if (cookies.length) response.setHeader('Set-Cookie', cookies);
    rotate();
    const data = Buffer.from(await result.arrayBuffer());
    response.writeHead(result.status).end(data);
    return;
  }
  response.writeHead(404, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify({ error: 'Not found' }));
}

export function createHandler(checkDatabase: CheckDatabase, staticDir?: string, api?: Api, openRegistration = false, protection?: Protection): RequestListener {
  const serve = staticDir && sirv(staticDir, {
    etag: true,
    maxAge: 0,
    setHeaders(response, path) {
      if (path.startsWith('/_astro/')) response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      if (path.startsWith('/sky/') || path === '/theme.js') response.setHeader('Cache-Control', 'public, max-age=86400');
    },
  });

  return (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'same-origin');
    response.setHeader('Content-Security-Policy', 'default-src \'self\'; base-uri \'none\'; frame-ancestors \'self\'; object-src \'none\'; form-action \'self\'; style-src \'self\' \'unsafe-inline\'');
    const path = request.url?.split('?', 1)[0] ?? '';
    if (path === '/api' || path.startsWith('/api/')) {
      return handleApi(request, response, path, checkDatabase, api, protection).catch(() => {
        response.writeHead(503, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ error: 'Service unavailable' }));
      });
    }

    if (!serve) {
      response.writeHead(404).end();
      return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }

    // Serve complete static assets. Leave API request headers untouched.
    delete request.headers.range;
    const page = entryPage(path);
    if (page === 'open' || page === 'internal') {
      response.writeHead(303, { Location: '/' }).end();
      return;
    }
    if (page) {
      if (protection && request.method === 'GET' && !protection.read(request.headers.cookie)) {
        response.setHeader('Set-Cookie', protection.issue());
      }
      const { tag, catalog } = resolveLocale(request.headers);
      response.setHeader('Vary', 'Accept-Language, Cookie');
      response.setHeader('Content-Language', tag);
      response.setHeader('Cache-Control', 'private, no-store');
      request.url = staticPath(page === 'login' && openRegistration ? 'open' : page, catalog);
    }
    if (page === 'register') {
      if (!api) return response.writeHead(303, { Location: '/' }).end();
      return api(request, '/api/registration').then((permission) => {
        if (permission?.status === 204) serve(request, response);
        else response.writeHead(303, { Location: '/' }).end();
      }).catch(() => response.writeHead(503).end());
    }
    serve(request, response);
  };
}
