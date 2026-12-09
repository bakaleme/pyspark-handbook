// Tiny static file server for local development. Run: bun serve.js
// Mirrors GitHub Pages where it matters for previewing the built site:
// custom 404.html (with a real 404 status) and HTTP Range support, which
// browsers require to seek/scrub MP4 video (Chromium, Safari).
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const PORT = Number(process.env.PORT || 4321);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
};

function notFound() {
  const page = path.join(ROOT, '404.html');
  if (fs.existsSync(page)) {
    return new Response(Bun.file(page), {
      status: 404,
      headers: { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' },
    });
  }
  return new Response('Not found', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

// Resolve a URL pathname inside ROOT, or return null when it escapes.
// The separator check matters: a sibling such as "dist-evil" also starts
// with the string "dist", so a bare startsWith(ROOT) would let it through.
function resolveInRoot(pathname) {
  const resolved = path.resolve(ROOT, `.${pathname}`);
  if (resolved !== ROOT && !resolved.startsWith(ROOT + path.sep)) return null;
  return resolved;
}

// Parse a single-range "Range" header against a file size.
// Returns { start, end } (inclusive), 'unsatisfiable' for a well-formed
// range that cannot be served (caller replies 416), or null when the header
// should be ignored (malformed or multi-range; RFC 9110 allows serving the
// full representation instead).
function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  let start;
  let end;
  if (match[1] === '') {
    const suffix = Number(match[2]);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return 'unsatisfiable';
    start = Math.max(size - suffix, 0);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (size === 0 || start > end || start >= size) return 'unsatisfiable';
  return { start, end };
}

export async function handleRequest(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', {
      status: 405,
      headers: { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  const isHead = request.method === 'HEAD';
  const url = new URL(request.url);
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return new Response('Bad request', {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  if (pathname.includes('\0')) {
    return new Response('Bad request', {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  if (!path.extname(pathname)) pathname += '.html';

  let file;
  try {
    file = resolveInRoot(pathname);
  } catch {
    return new Response('Bad request', {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  if (!file) return notFound();

  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return notFound();
  }
  if (!stat.isFile()) return notFound();

  const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const range = request.headers.get('range');
  const parsed = range ? parseRange(range, stat.size) : null;

  if (parsed === 'unsatisfiable') {
    return new Response(isHead ? null : 'Range not satisfiable', {
      status: 416,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Range': `bytes */${stat.size}`,
        'Accept-Ranges': 'bytes',
      },
    });
  }
  if (parsed) {
    const { start, end } = parsed;
    return new Response(isHead ? null : Bun.file(file).slice(start, end + 1), {
      status: 206,
      headers: {
        'Content-Type': type,
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(end - start + 1),
        'Cache-Control': 'no-cache',
      },
    });
  }
  return new Response(isHead ? null : Bun.file(file), {
    headers: {
      'Content-Type': type,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(stat.size),
      'Cache-Control': 'no-cache',
    },
  });
}

if (import.meta.main) {
  const server = Bun.serve({ port: PORT, fetch: handleRequest });
  console.log(`PySpark course running at http://localhost:${server.port}`);
}
