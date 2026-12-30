/** Serves the built site with its real production headers and token function. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { exchange } from '../api/lib/exchange.mjs';

const root = resolve('dist');
const { globalHeaders } = JSON.parse(await readFile(resolve(root, 'staticwebapp.config.json'), 'utf8'));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const port = Number(process.env.PORT ?? 4321);

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname === '/api/token' && req.method === 'POST') {
    let text = '';
    for await (const chunk of req) text += chunk;
    let code;
    try { code = JSON.parse(text).code; } catch { /* reported as a bad code */ }
    const r = await exchange(code);
    return res.writeHead(r.status, { ...globalHeaders, ...r.headers }).end(r.body);
  }
  const file = resolve(root, `.${pathname === '/' ? '/index.html' : decodeURIComponent(pathname)}`);
  if (!file.startsWith(root + sep)) return res.writeHead(404).end();
  try {
    const body = await readFile(file);
    res.writeHead(200, { ...globalHeaders, 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404, globalHeaders).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/`));
