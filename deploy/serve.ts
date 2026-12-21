import { readFile, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';

/**
 * Serves the built app (dist/) behind the homelab's Caddy. No dependencies: Node runs this file
 * directly. See the "Hosting" page of the docs.
 */

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

export type Reply = {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly file: string | null;
};

/** Decides what to send for a request path: a file under root, the health check, or an error. */
export const resolveRequest = async (root: string, method: string, url: string): Promise<Reply> => {
  if (method !== 'GET' && method !== 'HEAD')
    return { status: 405, headers: { Allow: 'GET, HEAD' }, file: null };
  const pathname = decodeURIComponent(new URL(url, 'http://local').pathname);
  if (pathname === '/health') return { status: 200, headers: { 'Content-Type': 'text/plain' }, file: null };
  const wanted = path.normalize(path.join(root, pathname === '/' ? 'index.html' : pathname));
  if (!wanted.startsWith(path.resolve(root) + path.sep)) return { status: 404, headers: {}, file: null };
  const found = await stat(wanted).catch(() => null);
  if (!found?.isFile()) return { status: 404, headers: {}, file: null };
  // Vite puts a content hash in every asset name, so those can be kept for a year; the page cannot.
  const immutable = pathname.startsWith('/assets/');
  return {
    status: 200,
    headers: {
      'Content-Type': TYPES[path.extname(wanted)] ?? 'application/octet-stream',
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    },
    file: wanted,
  };
};

export const handler =
  (root: string) =>
  async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    try {
      const reply = await resolveRequest(root, req.method ?? 'GET', req.url ?? '/');
      res.writeHead(reply.status, { ...SECURITY_HEADERS, ...reply.headers });
      if (reply.status === 200 && reply.file === null) res.end('ok');
      else if (reply.file && req.method !== 'HEAD') res.end(await readFile(reply.file));
      else res.end(reply.status === 404 ? 'Not found' : '');
    } catch {
      if (!res.headersSent) res.writeHead(400, SECURITY_HEADERS);
      res.end('Bad request');
    }
  };

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = path.resolve(process.env.STATIC_DIR ?? 'dist');
  const port = Number(process.env.PORT ?? 8790);
  const host = process.env.HOST ?? '127.0.0.1';
  const server = createServer(handler(root)).listen(port, host, () => {
    console.log(`Skywatch on http://${host}:${port}, serving ${root}`);
  });
  process.on('SIGTERM', () => server.close(() => process.exit(0)));
}
