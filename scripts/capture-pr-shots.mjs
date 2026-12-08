// Captures viewport and full-page review screenshots of legal and support pages
// after a build at desktop (1280) and phone (390) widths on pull requests.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const root = path.resolve(import.meta.dirname, '..');
const distDir = path.join(root, 'dist');
const outDir = path.join(root, 'pr-screenshots');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function serveDir(dir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = path.join(dir, pathname);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
      if (!filePath.startsWith(dir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const stat = fs.statSync(filePath);
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': stat.size,
      });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, origin: `http://127.0.0.1:${port}` });
    });
  });
}

async function openPage(page, url) {
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(async () => {
    try {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 3000))]);
    } catch {
      // Fall back to local metrics if web fonts are unreachable.
    }
  });
  await page.waitForTimeout(200);
}

fs.mkdirSync(outDir, { recursive: true });

const server = await serveDir(distDir);
const browser = await chromium.launch();

try {
  const page = await browser.newPage();
  await page.route('https://static.cloudflareinsights.com/**', (r) => r.abort());

  const targets = [
    { name: 'android-privacy', route: '/privacy/bible-bedtimes-android/' },
    { name: 'privacy', route: '/privacy/' },
    { name: 'terms', route: '/terms/' },
    { name: 'support', route: '/support/' },
  ];

  const viewports = [
    { label: '1280', width: 1280, height: 900 },
    { label: '390', width: 390, height: 844 },
  ];

  for (const target of targets) {
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await openPage(page, `${server.origin}${target.route}`);
      await page.screenshot({ path: path.join(outDir, `${target.name}-${vp.label}.png`) });
      await page.screenshot({ path: path.join(outDir, `${target.name}-${vp.label}-full.png`), fullPage: true });
    }
  }
} finally {
  await browser.close();
  server.server.close();
}
