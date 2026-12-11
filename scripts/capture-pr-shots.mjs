// Captures viewport and full-page review screenshots after a build:
// - Five main landing pages across desktop (1280), iPhone Safari (390x844,
//   716px of page) and Android Chrome (412x915, 787px of page), plus
//   post-sample end cards and first-screen fold metrics.
// - Legal and support pages at desktop (1280x900) and phone (390x844) widths.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const root = path.resolve(import.meta.dirname, '..');
const distDir = path.join(root, 'dist');
const sampleDir = path.join(root, 'dist-sample');
const outDir = path.join(root, 'pr-screenshots');

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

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

async function loadLazyImages(page) {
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
}

fs.mkdirSync(outDir, { recursive: true });

const mainServer = await serveDir(distDir);
const sampleServer = fs.existsSync(sampleDir) ? await serveDir(sampleDir) : null;
const browser = await chromium.launch();

try {
  const targets = [
    { name: 'prayers', route: '/bedtime-prayers-for-adults/', full: true },
    { name: 'sleep-stories', route: '/bible-sleep-stories/', full: false },
    { name: 'verses', route: '/bible-verses-for-sleep/', full: false },
    { name: 'psalms', route: '/psalms-for-sleep/', full: false },
    { name: 'home', route: '/', full: false },
  ];

  const profiles = [
    { label: '1280', width: 1280, height: 800, fold: 800, userAgent: undefined },
    { label: '390', width: 390, height: 844, fold: 716, userAgent: IPHONE_UA },
    { label: '412-android', width: 412, height: 915, fold: 787, userAgent: ANDROID_UA },
  ];

  const report = [];

  for (const profile of profiles) {
    const context = await browser.newContext({
      viewport: { width: profile.width, height: profile.height },
      ...(profile.userAgent ? { userAgent: profile.userAgent } : {}),
    });
    const page = await context.newPage();
    await page.route('https://static.cloudflareinsights.com/**', (r) => r.abort());

    for (const target of targets) {
      await openPage(page, `${mainServer.origin}${target.route}`);
      const metrics = await page.evaluate((fold) => {
        const bottomOf = (sel) => {
          const el = [...document.querySelectorAll(sel)].find((node) => {
            const rect = node.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          });
          if (!el) return null;
          const rect = el.getBoundingClientRect();
          return Math.round(rect.bottom);
        };
        const player = bottomOf('[data-sample]');
        const store = bottomOf(
          '[data-early-cta] a.btn-gold, [data-hero-early-btns] a.btn-gold, [data-early-cta] [data-android-ios-link], [data-hero-early-btns] [data-android-ios-link]',
        );
        const trial = bottomOf('[data-early-cta] [data-trial-note], [data-hero-early-foot] [data-trial-note]');
        const maxBottom = Math.max(player ?? 0, store ?? 0, trial ?? 0);
        return { player, store, trial, maxBottom, spare: fold - maxBottom };
      }, profile.fold);
      report.push({ page: target.name, profile: profile.label, fold: profile.fold, ...metrics });

      await page.screenshot({ path: path.join(outDir, `${target.name}-${profile.label}.png`) });
      if (target.full && profile.label !== '412-android') {
        await loadLazyImages(page);
        await page.screenshot({ path: path.join(outDir, `${target.name}-${profile.label}-full.png`), fullPage: true });
      }
    }
    await context.close();
  }

  // Capture legal and support pages at desktop (1280x900) and phone (390x844).
  const legalTargets = [
    { name: 'android-privacy', route: '/privacy/bible-bedtimes-android/' },
    { name: 'privacy', route: '/privacy/' },
    { name: 'terms', route: '/terms/' },
    { name: 'support', route: '/support/' },
  ];
  const legalViewports = [
    { label: '1280', width: 1280, height: 900 },
    { label: '390', width: 390, height: 844 },
  ];
  {
    const page = await browser.newPage();
    await page.route('https://static.cloudflareinsights.com/**', (r) => r.abort());
    for (const target of legalTargets) {
      for (const vp of legalViewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await openPage(page, `${mainServer.origin}${target.route}`);
        await page.screenshot({ path: path.join(outDir, `${target.name}-${vp.label}.png`) });
        await loadLazyImages(page);
        await page.screenshot({ path: path.join(outDir, `${target.name}-${vp.label}-full.png`), fullPage: true });
      }
    }
    await page.close();
  }

  // Capture ended-state cards on prayers (Premium) and sleep-stories (Free) at 1280 and 390.
  if (sampleServer) {
    const endedTargets = [
      { name: 'prayers', route: '/bedtime-prayers-for-adults/' },
      { name: 'sleep-stories', route: '/bible-sleep-stories/' },
    ];
    for (const profile of profiles.filter((p) => p.label !== '412-android')) {
      const context = await browser.newContext({
        viewport: { width: profile.width, height: profile.height },
        ...(profile.userAgent ? { userAgent: profile.userAgent } : {}),
      });
      const page = await context.newPage();
      await page.route('https://static.cloudflareinsights.com/**', (r) => r.abort());
      for (const target of endedTargets) {
        await openPage(page, `${sampleServer.origin}${target.route}`);
        const playBtn = page.locator('[data-sample] .sample-play').first();
        const endedBar = page.locator('[data-sample-ended]').first();
        if ((await playBtn.count()) > 0 && (await endedBar.count()) > 0) {
          await playBtn.click();
          await endedBar.waitFor({ state: 'visible', timeout: 20_000 });
          await page.waitForTimeout(150);
          await page.screenshot({ path: path.join(outDir, `${target.name}-${profile.label}-ended.png`) });
        }
      }
      await context.close();
    }
  }

  fs.writeFileSync(path.join(outDir, 'fold-metrics.json'), JSON.stringify(report, null, 2));
  for (const row of report) {
    console.log(
      `${row.page.padEnd(14)} ${row.profile.padEnd(12)} fold=${row.fold} player=${row.player} store=${row.store} trial=${row.trial} max=${row.maxBottom} spare=${row.spare}px`,
    );
  }
} finally {
  await browser.close();
  mainServer.server.close();
  sampleServer?.server.close();
}
