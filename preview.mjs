import { createServer } from 'node:http';
import { readFileSync, writeFileSync, readdirSync, statSync, copyFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

let root = resolve(process.argv.find((arg) => arg.startsWith('--output='))?.slice(9) || 'dist');
const port = Number(process.env.SPARK_PREVIEW_PORT || 4381);
const address = `http://127.0.0.1:${port}`;
const list = () =>
  readdirSync(root, { recursive: true })
    .filter((file) => statSync(join(root, file)).isFile())
    .map((file) => '/' + file.replaceAll('\\', '/'));

// Only static app assets are cached. Workspace entries stay in IndexedDB.
function packageWeb() {
  const manifest = {
    name: 'SPARK OS',
    short_name: 'SPARK',
    display: 'standalone',
    start_url: '/',
    theme_color: '#faf8f4',
    background_color: '#faf8f4',
    id: '/',
    scope: '/',
    description: 'Private goals, habits, plans and study coaching.',
    categories: ['productivity', 'education'],
    // The sunburst sits inside the 40% safe zone, so the same artwork also works as a maskable
    // icon and fills Android's home-screen shape instead of sitting on a white circle.
    icons: [192, 512].flatMap((d) =>
      ['any', 'maskable'].map((purpose) => ({
        src: `/spark-${d}.png`,
        sizes: `${d}x${d}`,
        type: 'image/png',
        purpose,
      })),
    ),
    // Long-press the home-screen icon to jump straight to these tabs.
    shortcuts: [
      { name: 'Plan', short_name: 'Plan', url: '/#plan' },
      { name: 'Review', short_name: 'Review', url: '/#review' },
    ],
  };
  for (const d of [192, 512]) copyFileSync(`spark-${d}.png`, join(root, `spark-${d}.png`));
  writeFileSync(join(root, 'manifest.webmanifest'), JSON.stringify(manifest));
  const index = join(root, 'index.html');
  let html = readFileSync(index, 'utf8');
  if (!html.includes('manifest.webmanifest')) {
    html = html.replace(
      '</head>',
      `<link rel="icon" href="/spark-192.png">
    <meta name="spark-os" content="focus-v1">
    <link rel="manifest" href="/manifest.webmanifest">
    <meta name="theme-color" content="#faf8f4">
    <style>html,body,#root{height:100%;margin:0}body{background:#faf8f4}*{scrollbar-width:thin;scrollbar-color:#aa927e72 transparent}button:focus-visible,[role=button]:focus-visible{outline:3px solid #d58e33;outline-offset:2px}</style>
    <script defer src="/install.js"></script></head>`,
    );
    writeFileSync(index, html);
  }
  writeFileSync(
    join(root, 'install.js'),
    `if('serviceWorker' in navigator) window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js'));`,
  );
  const urls = list().filter((path) => path != '/sw.js' && !path.endsWith('.map'));
  const worker = `const CACHE = 'spark-local-${Date.now()}';
const paths = ${JSON.stringify(urls)};
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const store=await caches.open(CACHE);
  await store.addAll(paths);
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const id of await caches.keys()) {
    if(id.startsWith('spark-local-')&&id!==CACHE) await caches.delete(id);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request;
  const url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==location.origin||!(url.pathname==='/'||paths.includes(decodeURI(url.pathname)))) return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if(req.mode==='navigate') {
      try {
        const response=await fetch(req);
        if(response.ok) return response;
      } catch {}
      return cache.match('/index.html');
    }
    return await cache.match(req,{ignoreSearch:true}) || fetch(req);
  })());
});`;
  writeFileSync(join(root, 'sw.js'), worker);
  console.log(`Offline app prepared: ${urls.length} static assets.`);
}

const types = {
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.wav': 'audio/wav',
  '.json': 'application/json',
  '.html': 'text/html; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
};

// Bridge Node's request to the same Web handler Vercel runs, so local tests exercise real API code.
async function bridge(req, res, handle) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers))
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  const request = new Request(`http://${req.headers.host}${req.url}`, {
    method: req.method,
    headers,
    body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
  });
  const response = await handle(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}

export function serve({ folder = root, port: listenPort = port, api } = {}) {
  root = resolve(folder);
  let allowed = new Set(list());
  return createServer((req, res) => {
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, address).pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (api && path.startsWith('/api/')) {
      bridge(req, res, api).catch(() => {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
      return;
    }
    if (path === '/') path = '/index.html';
    if (path === '/index.html' || path === '/sw.js') allowed = new Set(list());
    if (!['GET', 'HEAD'].includes(req.method) || !allowed.has(path)) {
      res.writeHead(404).end();
      return;
    }
    try {
      const data = readFileSync(join(root, path));
      res.writeHead(200, {
        'Content-Type': types[extname(path)] ?? 'application/octet-stream',
        'Content-Length': data.length,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
        'X-SPARK-Preview': 'phase-one',
      });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      res.writeHead(404).end();
    }
  }).listen(listenPort, '127.0.0.1');
}

function launch() {
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    spawn('explorer.exe', [address], { stdio: 'ignore', detached: true }).unref();
  }
}

function verify() {
  const env = process.env;
  const missing = [
    !(env.DATABASE_URL || env.POSTGRES_URL) && 'DATABASE_URL (Neon)',
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(env.SPARK_OWNER_EMAIL || '') && 'SPARK_OWNER_EMAIL',
    !(env.SPARK_OWNER_PASSWORD_HASH || '').startsWith('scrypt$') && 'SPARK_OWNER_PASSWORD_HASH',
    (env.SPARK_SESSION_SECRET || '').length < 32 && 'SPARK_SESSION_SECRET',
  ].filter(Boolean);
  if (!missing.length) {
    console.log(`SPARK server settings found${env.GROQ_API_KEY ? ' · Groq wording enabled' : ''}.`);
    return;
  }
  const message = `Missing Vercel environment values: ${missing.join(', ')}. Run "npm run owner" locally and connect Neon, then redeploy.`;
  if (env.VERCEL_ENV === 'production') throw new Error(message);
  console.warn(message);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (process.argv.includes('--verify')) verify();
  else if (process.argv.includes('--pack')) packageWeb();
  else {
    let api;
    if (process.argv.includes('--api')) {
      const { createSpark } = await import('./server/spark.mjs');
      let query;
      const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
      if (url) {
        const { neon } = await import('@neondatabase/serverless');
        const sql = neon(url);
        query = (text, params) => sql.query(text, params);
      } else {
        const { PGlite } = await import('@electric-sql/pglite');
        const pg = new PGlite();
        query = async (text, params) => (await pg.query(text, params)).rows;
        console.log('No DATABASE_URL: using a temporary in-memory database for this session.');
      }
      api = createSpark({ query, env: process.env });
    }
    const server = serve({ api });
    server.on('error', async (error) => {
      if (error.code === 'EADDRINUSE') {
        const answer = await fetch(address).catch(() => null);
        if (answer?.headers.get('x-spark-preview') === 'phase-one') {
          console.log(`Already running at ${address}`);
          launch();
          return;
        }
      }
      console.error(error.message);
      process.exitCode = 1;
    });
    server.on('listening', () => {
      console.log(
        `SPARK OS · ${address} · ${api ? 'with local API' : 'Local demo'}. Press Ctrl+C to stop.`,
      );
      launch();
    });
  }
}
