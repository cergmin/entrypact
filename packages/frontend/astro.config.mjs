import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'astro/config';
import { resolveLocale } from '../common/locale';

const api = 'http://127.0.0.1:4322';

export default defineConfig({
  output: 'static',
  devToolbar: { enabled: false },
  outDir: '../../dist/frontend',
  server: { host: '127.0.0.1', port: 4321 },
  vite: {
    build: { emptyOutDir: true },
    plugins: [{
      name: 'registration-pages',
      configureServer(server) {
        const routes = fileURLToPath(new URL('../common/entry-page.ts', import.meta.url));
        // Astro prerenders pages without cookies. Select the static page before rendering.
        server.middlewares.use(async (request, response, next) => {
          // WebAuthn requires a domain for the relying party, even on loopback.
          const path = request.url?.split('?')[0] ?? '';
          if (request.headers.host === '127.0.0.1:4321' && path.startsWith('/') && path !== '/api/ready'
            && ['GET', 'HEAD'].includes(request.method ?? '')) {
            response.writeHead(307, {
              'Location': 'http://localhost:4321' + request.url,
              'Cache-Control': 'no-store',
              'Referrer-Policy': 'no-referrer',
            }).end();
            return;
          }
          if (path.startsWith('/sky/')) response.setHeader('Cache-Control', 'public, max-age=3600');
          // Use Vite's live module graph so newly added pages also get localized in dev.
          const { entryPage, staticPath } = await server.ssrLoadModule('/@fs/' + routes);
          const page = entryPage(path);
          if (!page) return next();
          if (page === 'internal' || page === 'open') {
            response.writeHead(303, { Location: '/' }).end();
            return;
          }
          const { tag, catalog } = resolveLocale(request.headers);
          response.setHeader('Content-Language', tag);
          response.setHeader('Vary', 'Accept-Language, Cookie');
          response.setHeader('Cache-Control', 'private, no-store');
          request.url = staticPath(page, catalog);
          try {
            const cookie = request.headers.cookie ?? '';
            const initial = !/(?:^|; *)entrypact\.security=/.test(cookie);
            if (!initial && page !== 'login' && page !== 'register') return next();
            const endpoint = page === 'login' ? '/api/settings' : page === 'register' ? '/api/registration' : '/api';
            const result = await globalThis.fetch(api + endpoint, { headers: { cookie } });
            const security = result.headers.getSetCookie().find(value => value.startsWith('entrypact.security='));
            if (security) response.setHeader('Set-Cookie', security);
            if (page === 'login') {
              const settings = await result.json();
              if (settings.registrationMode === 'open') request.url = staticPath('open', catalog);
              return next();
            }
            if (page !== 'register' || result.status === 204) return next();
            response.writeHead(303, { Location: '/' }).end();
          }
          catch {
            if (page !== 'register') return next();
            response.writeHead(503).end();
          }
        });
      },
    }],
    server: {
      strictPort: true,
      proxy: { '^/api(?:/|[?]|$)': api },
    },
    resolve: {
      alias: {
        '@frontend': fileURLToPath(new URL('./src', import.meta.url)),
        '@common': fileURLToPath(new URL('../common', import.meta.url)),
      },
    },
  },
});
