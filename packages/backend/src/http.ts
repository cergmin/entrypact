import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http';
import sirv from 'sirv';

type CheckDatabase = () => Promise<unknown>;

async function handleApi(request: IncomingMessage, response: ServerResponse, path: string, checkDatabase: CheckDatabase) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method === 'GET' && (path === '/api' || path === '/api/')) {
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

  response.writeHead(404, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify({ error: 'Not found' }));
}

export function createHandler(checkDatabase: CheckDatabase, staticDir?: string): RequestListener {
  const serve = staticDir && sirv(staticDir, { etag: true, maxAge: 0 });

  return (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    const path = request.url?.split('?', 1)[0] ?? '';
    if (path === '/api' || path.startsWith('/api/')) {
      return handleApi(request, response, path, checkDatabase);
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
    serve(request, response);
  };
}
