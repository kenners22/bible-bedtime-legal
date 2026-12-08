// Captures viewport and full-page review screenshots of key pages after a build.
// Used on pull requests to inspect layout changes at desktop (1280) and phone (390) widths.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const root = path.resolve(import.meta.dirname, '..');
const distDir = path.join(root, 'dist');
const sampleDir = path.join(root, 'dist-sample');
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
  '.m4a': 'audio/mp4',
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
      const type = MIME[ext] || 'application/octet-stream';
      const range = req.headers.range;
      if (range) {
        const match = range.match(/bytes=(\d*)-(\d*)/);
        const start = match && match[1] ? Number(match[1]) : 0;
        const end = match && match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
        res.writeHead(206, {
          'Content-Type': type,
          'Accept-Ranges': 'bytes',
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Content-Length': end - start + 1,
        });
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
      res.writeHead(200, {
        'Content-Type': type,
        'Accept-Ranges': 'bytes',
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

const mainServer = await serveDir(distDir);
const sampleServer = fs.existsSync(sampleDir) ? await serveDir(sampleDir) : null;
const browser = await chromium.launch();

try {
  const page = await browser.newPage();
  await page.route('https://static.cloudflareinsights.com/**', (r) => r.abort());

  const targets = [
    { name: 'prayers', route: '/bedtime-prayers-for-adults/', full: true },
    { name: 'sleep-stories', route: '/bible-sleep-stories/', full: false },
    { name: 'home', route: '/', full: false },
  ];

  const viewports = [
    { label: '1280', width: 1280, height: 900 },
    { label: '390', width: 390, height: 844 },
  ];

  for (const target of targets) {
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await openPage(page, `${mainServer.origin}${target.route}`);
      await page.screenshot({ path: path.join(outDir, `${target.name}-${vp.label}.png`) });
      if (target.full) {
        await page.evaluate(async () => {
          for (const img of document.querySelectorAll('img[loading="lazy"]')) {
            img.loading = 'eager';
            img.scrollIntoView();
          }
          window.scrollTo(0, 0);
          await Promise.all(
            [...document.querySelectorAll('img')].map((img) =>
              img.complete
                ? Promise.resolve()
                : new Promise((resolve) => {
                    img.addEventListener('load', resolve, { once: true });
                    img.addEventListener('error', resolve, { once: true });
                    setTimeout(resolve, 3000);
                  }),
            ),
          );
        });
        await page.waitForTimeout(150);
        await page.screenshot({ path: path.join(outDir, `${target.name}-${vp.label}-full.png`), fullPage: true });
      }
    }
  }

  // If the stand-in sample build has the post-sample bar on the prayers page,
  // play the short stand-in sample to its end and capture that state too.
  if (sampleServer) {
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await openPage(page, `${sampleServer.origin}/bedtime-prayers-for-adults/`);
      const playBtn = page.locator('[data-sample] .sample-play');
      const endedBar = page.locator('[data-sample-ended]');
      if ((await playBtn.count()) > 0 && (await endedBar.count()) > 0) {
        await playBtn.click();
        await endedBar.waitFor({ state: 'visible', timeout: 20_000 });
        await page.waitForTimeout(150);
        await page.screenshot({ path: path.join(outDir, `prayers-${vp.label}-ended.png`) });
      }
    }
  }
} finally {
  await browser.close();
  mainServer.server.close();
  sampleServer?.server.close();
}
