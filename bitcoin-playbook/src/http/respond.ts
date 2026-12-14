/**
 * Response helpers: security headers, optional gzip, JSON and HTML writers, and
 * a static file handler with an explicit path-traversal guard.
 */

import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { readFile, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve, extname } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.json', '.svg', '.txt']);
const MIN_COMPRESS = 1_024;

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

export interface SecurityOptions {
  /** Emit HSTS only when the app is actually served over TLS in production. */
  readonly https: boolean;
}

/**
 * Strict CSP. No third-party origins are permitted anywhere, which is why the
 * charts are inline SVG and the stylesheet is local: there is nothing external
 * left to allow.
 */
export function applySecurityHeaders(res: ServerResponse, options: SecurityOptions): void {
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'none'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' data:",
      "font-src 'self'",
      "connect-src 'self'",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
      "object-src 'none'",
    ].join('; '),
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=(), payment=()');
  res.setHeader('X-Robots-Tag', 'index, follow');
  if (options.https) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
}

function acceptsGzip(req: IncomingMessage): boolean {
  const header = req.headers['accept-encoding'];
  return typeof header === 'string' && /\bgzip\b/.test(header);
}

async function writeBody(
  req: IncomingMessage,
  res: ServerResponse,
  body: string,
  contentType: string,
  extension: string,
): Promise<void> {
  const buffer = Buffer.from(body, 'utf8');
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'HEAD') {
    res.setHeader('Content-Length', String(buffer.byteLength));
    res.end();
    return;
  }

  if (buffer.byteLength >= MIN_COMPRESS && COMPRESSIBLE.has(extension) && acceptsGzip(req)) {
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    await pipeline(Readable.from(buffer), createGzip({ level: 6 }), res);
    return;
  }
  res.setHeader('Content-Length', String(buffer.byteLength));
  res.end(buffer);
}

export async function sendHtml(
  req: IncomingMessage,
  res: ServerResponse,
  html: string,
  options: { readonly status?: number; readonly cacheControl?: string } = {},
): Promise<void> {
  res.statusCode = options.status ?? 200;
  res.setHeader('Cache-Control', options.cacheControl ?? 'no-cache');
  await writeBody(req, res, html, 'text/html; charset=utf-8', '.html');
}

export async function sendJson(
  req: IncomingMessage,
  res: ServerResponse,
  data: unknown,
  options: { readonly status?: number; readonly cacheControl?: string } = {},
): Promise<void> {
  res.statusCode = options.status ?? 200;
  res.setHeader('Cache-Control', options.cacheControl ?? 'no-store');
  await writeBody(req, res, JSON.stringify(data, null, 2), 'application/json; charset=utf-8', '.json');
}

export async function sendText(
  req: IncomingMessage,
  res: ServerResponse,
  text: string,
  options: { readonly status?: number; readonly cacheControl?: string } = {},
): Promise<void> {
  res.statusCode = options.status ?? 200;
  res.setHeader('Cache-Control', options.cacheControl ?? 'no-store');
  await writeBody(req, res, text, 'text/plain; charset=utf-8', '.txt');
}

export class HttpError extends Error {
  override name = 'HttpError';
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Serve a file from `root`.
 *
 * The guard is a containment check on the fully resolved path, not a string
 * prefix test, so `..`, absolute paths, encoded traversal and null bytes are all
 * rejected the same way. Only extensions in CONTENT_TYPES are served.
 */
export async function sendStatic(
  req: IncomingMessage,
  res: ServerResponse,
  root: string,
  urlPath: string,
): Promise<void> {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    throw new HttpError(400, 'malformed URL encoding');
  }
  if (decoded.includes('\0')) throw new HttpError(400, 'malformed path');

  const target = resolve(root, `.${decoded}`);
  const rel = relative(root, target);
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) {
    throw new HttpError(403, 'path outside the public directory');
  }

  const extension = extname(target).toLowerCase();
  const contentType = CONTENT_TYPES[extension];
  if (!contentType) throw new HttpError(404, 'unsupported file type');

  let info;
  try {
    info = await stat(target);
  } catch {
    throw new HttpError(404, 'not found');
  }
  if (!info.isFile()) throw new HttpError(404, 'not found');

  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  if (req.headers['if-none-match'] === etag) {
    res.statusCode = 304;
    res.setHeader('ETag', etag);
    res.end();
    return;
  }

  const body = await readFile(target);
  res.statusCode = 200;
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('ETag', etag);

  if (req.method === 'HEAD') {
    res.setHeader('Content-Length', String(body.byteLength));
    res.end();
    return;
  }

  if (body.byteLength >= MIN_COMPRESS && COMPRESSIBLE.has(extension) && acceptsGzip(req)) {
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    await pipeline(Readable.from(body), createGzip({ level: 6 }), res);
    return;
  }
  res.setHeader('Content-Length', String(body.byteLength));
  res.end(body);
}

/** HTML error page. Never includes a stack trace or internal detail. */
export function errorPage(status: number, message: string): string {
  const title = status === 404 ? 'Page not found' : 'Something went wrong';
  return `<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${status} — ${title}</title>
<link rel="stylesheet" href="/styles.css" />
</head><body class="error-page">
<div class="wrap">
<p class="eyebrow">Error ${status}</p>
<h1>${title}</h1>
<p class="lede">${message}</p>
<p><a class="button" href="/">Back to the overview</a></p>
</div></body></html>`;
}
