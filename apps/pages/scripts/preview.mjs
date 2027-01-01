// Serves out/ under the base path, as GitHub Pages does: node scripts/preview.mjs [port]
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../out', import.meta.url));
const base = process.env.PAGES_BASE_PATH ?? '/Diwan';
const port = Number(process.argv[2] ?? 3200);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (!url.pathname.startsWith(`${base}/`)) {
    response.writeHead(302, { location: `${base}/` }).end();
    return;
  }
  let path = normalize(join(out, decodeURIComponent(url.pathname.slice(base.length))));
  if (path !== normalize(out) && !path.startsWith(join(out, sep)))
    return void response.writeHead(400).end();
  if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
  if (!existsSync(path)) {
    if (existsSync(`${path}/index.html`)) {
      response.writeHead(301, { location: `${url.pathname}/` }).end();
      return;
    }
    response.writeHead(404, { 'content-type': types['.html'] });
    createReadStream(join(out, '404.html')).pipe(response);
    return;
  }
  response.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' });
  createReadStream(path).pipe(response);
}).listen(port, '127.0.0.1', () => console.info(`http://localhost:${port}${base}/`));
