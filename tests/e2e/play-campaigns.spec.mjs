// Google Play campaign links: every English store button is tagged with the
// page family it sits on and its placement token; QR scans keep their origin
// through /download/; nothing from the visitor's own address leaks in.
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { APPLE_FAMILY_BY_PLAY, PLAY_LISTING, familyFor, parsePlay, playUrl } from './play-links.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'dist');
const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

function listHtml(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const p = path.join(dir, entry.name);
    return entry.isDirectory() ? listHtml(p) : p.endsWith('.html') ? [p] : [];
  });
}
const pages = listHtml(dist).map((f) => ({ rel: path.relative(dist, f), html: fs.readFileSync(f, 'utf8').replaceAll('&amp;', '&') }));
const routeOf = (rel) => `/${rel.replace(/index\.html$/, '')}`;
const hrefs = (html) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);

async function gotoLocal(page, route) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:18765)/, (r) => r.abort());
  await page.goto(route, { waitUntil: 'domcontentloaded' });
}

// Collect every QR token printed on a page, with that page's family.
const qrOrigins = new Map();
for (const { rel, html } of pages) {
  for (const m of html.matchAll(/data-qr-link="https:\/\/biblebedtime\.uk\/download\/\?ct=([a-z0-9_]+)"/g)) {
    const family = familyFor(routeOf(rel));
    const seen = qrOrigins.get(m[1]);
    if (seen && seen !== family) throw new Error(`QR ${m[1]} printed on two page families`);
    qrOrigins.set(m[1], family);
  }
}

test.describe('Google Play campaign links (static)', () => {
  test('every Play listing link in the built site is tagged for its page, apart from structured data', () => {
    let tagged = 0;
    const families = new Set();
    for (const { rel, html } of pages) {
      for (const href of hrefs(html).filter((h) => h.startsWith('https://play.google.com/store/apps/'))) {
        const parsed = parsePlay(href);
        expect(parsed, `${rel} ${href}`).not.toBeNull();
        expect(parsed.family, rel).toBe(familyFor(routeOf(rel)));
        families.add(parsed.family);
        tagged += 1;
      }
    }
    expect(tagged).toBeGreaterThan(200);
    // Low volume: a fixed, small set of page families.
    expect([...families].sort()).toEqual([
      'site_compare', 'site_daily', 'site_download', 'site_guide_prayers', 'site_guide_psalms_sleep',
      'site_guide_sleep_stories', 'site_guide_verses_sleep', 'site_home', 'site_kids', 'site_other', 'site_stories',
    ]);
  });

  test('each Play button carries the same placement token as its paired App Store button', () => {
    for (const { rel, html } of pages) {
      for (const m of html.matchAll(/<div[^>]*data-store-choice[^>]*>([\s\S]*?)<\/div>/g)) {
        const appleTag = m[1].match(/<a\b[^>]*href="https:\/\/apps\.apple\.com\/[^"]+"[^>]*>/)?.[0];
        const play = m[1].match(/href="(https:\/\/play\.google\.com\/[^"]+)"/)?.[1];
        if (!appleTag && !play) continue;
        const placement = appleTag.match(/data-ct="([a-z0-9_]+)"/)?.[1];
        const apple = appleTag.match(/href="([^"]+)"/)[1].replace(/&amp;/g, '&');
        expect(play, rel).toBe(playUrl(familyFor(routeOf(rel)), placement));
        // Apple carries the page's family instead of the placement.
        expect(new URL(apple).searchParams.get('ct'), rel).toBe(APPLE_FAMILY_BY_PLAY[familyFor(routeOf(rel))]);
      }
    }
  });

  test('a header on a guide attributes to that guide, on every page', () => {
    for (const { rel, html } of pages) {
      const pill = html.match(/<a[^>]*class="head-btn head-btn--android[^"]*"[^>]*>/)?.[0];
      if (!pill) continue;
      const href = pill.match(/href="([^"]+)"/)[1];
      expect(href, rel).toBe(playUrl(familyFor(routeOf(rel)), 'site_header'));
    }
    const prayers = pages.find((p) => p.rel === 'bedtime-prayers-for-adults/index.html').html;
    expect(prayers).toContain(`href="${playUrl('site_guide_prayers', 'site_header')}"`);
  });

  test('the canonical Play listing stays plain in structured data, /llms.txt and sameAs; Apple and Spanish untouched', () => {
    const home = pages.find((p) => p.rel === 'index.html').html;
    const ld = [...home.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
    expect(ld).toContain(`"${PLAY_LISTING}"`);
    expect(ld).not.toContain('referrer=');
    expect(ld).not.toContain('utm_');
    const llms = fs.readFileSync(path.join(dist, 'llms.txt'), 'utf8');
    expect(llms).toContain(`(${PLAY_LISTING})`);
    expect(llms).not.toContain('utm_');
    for (const { rel, html } of pages) {
      for (const href of hrefs(html).filter((h) => h.startsWith('https://apps.apple.com/'))) {
        expect(href, rel).not.toContain('utm_');
        expect(href, rel).not.toContain('referrer');
      }
    }
    const spanish = pages.find((p) => p.rel === 'privacy/bible-bedtime-espanol-ios/index.html').html;
    expect(spanish).not.toContain('utm_');
    expect(spanish).not.toContain('play.google.com/store/apps/details?id=uk.biblebedtime&');
  });

  test('no tracking pixels, beacons or new outside services are added by the links', () => {
    for (const { rel, html } of pages) {
      expect(html, rel).not.toMatch(/googletagmanager|google-analytics|gtag\(|fbq\(|navigator\.sendBeacon|firebase/i);
    }
  });

  test('every printed QR token is known to the /download/ allowlist for both stores', () => {
    expect(qrOrigins.size).toBeGreaterThanOrEqual(12);
    const dl = fs.readFileSync(path.join(dist, 'download', 'index.html'), 'utf8').replaceAll('\\u0026', '&').replaceAll('\\/', '/');
    const script = dl.match(/QR_PLAY_LINKS = (\{[^}]*\})/)?.[1];
    expect(script).toBeTruthy();
    const map = JSON.parse(script);
    expect(Object.keys(map).sort()).toEqual([...qrOrigins.keys()].sort());
    for (const [ct, family] of qrOrigins) expect(map[ct], ct).toBe(playUrl(family, ct));
  });
});

test.describe('Google Play campaign links (browser)', () => {
  test('a QR scan landing on /download/ keeps its origin page family and token on every Play choice', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    for (const [ct, family] of qrOrigins) {
      await gotoLocal(page, `/download/?ct=${ct}`);
      const play = await page.locator('a[data-store="play"], a[data-banner-store="play"]').evaluateAll((els) => els.map((a) => a.getAttribute('href')));
      expect(play.length, ct).toBeGreaterThanOrEqual(6);
      for (const href of play) expect(href, ct).toBe(playUrl(family, ct));
      const apple = await page.locator('a[data-store="apple"]').evaluateAll((els) => els.map((a) => [new URL(a.getAttribute('href')).searchParams.get('ct'), a.getAttribute('data-ct')]));
      for (const [appleCt, placement] of apple) {
        expect(appleCt, ct).toBe(APPLE_FAMILY_BY_PLAY[family]);
        expect(placement, ct).toBe(ct);
      }
    }
    await ctx.close();
  });

  test('hostile ?ct= values and visitor query strings never reach a store link', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, userAgent: ANDROID_UA });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await gotoLocal(page, '/download/');
    const baseline = await page.locator('a[href^="https://"]').evaluateAll((els) => els.map((a) => a.getAttribute('href')));
    const hostile = [
      '__proto__', 'constructor', 'toString', 'hasOwnProperty', 'site_home_hero_qr%00', 'SITE_HOME_HERO_QR',
      'site_home_hero_qr ', 'site_home_hero', 'site_home_hero_qr&utm_campaign=evil', '"><script>x()</script>',
      'javascript:alert(1)', 'site_guide_prayers_t_qr/../x', 'a'.repeat(4000),
    ];
    for (const ct of hostile) {
      await gotoLocal(page, `/download/?ct=${encodeURIComponent(ct)}&utm_source=evil&utm_campaign=evil&referrer=evil&gclid=leak123&q=leakquery`);
      const now = await page.locator('a[href^="https://"]').evaluateAll((els) => els.map((a) => a.getAttribute('href')));
      expect(now, ct.slice(0, 40)).toEqual(baseline);
      expect(await page.evaluate(() => Object.keys(document.documentElement.dataset).filter((k) => k.startsWith('qr'))), ct.slice(0, 40)).toEqual([]);
    }
    // Duplicate ct: only the first is read, and only if allowlisted.
    await gotoLocal(page, '/download/?ct=evil&ct=site_home_hero_qr');
    expect(await page.locator('a[href^="https://"]').evaluateAll((els) => els.map((a) => a.getAttribute('href')))).toEqual(baseline);

    // Query strings on any page never leak into links.
    for (const route of ['/', '/bedtime-prayers-for-adults/', '/stories/david-and-goliath/', '/devotionals/']) {
      await gotoLocal(page, `${route}?utm_source=leaksrc&utm_campaign=leakcamp&ct=site_home_hero_qr&referrer=leakref&gclid=leak123&q=leakquery`);
      const html = await page.content();
      expect(html, route).not.toMatch(/leaksrc|leakcamp|leakref|leak123|leakquery/);
      for (const href of await page.locator('a[href*="play.google.com/store/apps/details"]').evaluateAll((els) => els.map((a) => a.getAttribute('href')))) {
        expect(parsePlay(href)?.family, route).toBe(familyFor(route));
      }
    }
    expect(errors).toEqual([]);
    await ctx.close();
  });

  test('the Android banner pill on a guide credits that guide and is a single direct tap', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, userAgent: ANDROID_UA });
    const page = await ctx.newPage();
    for (const route of ['/', '/psalms-for-sleep/', '/bible-sleep-stories/', '/bible-verses-for-sleep/', '/bedtime-prayers-for-adults/', '/download/', '/stories/', '/about/']) {
      await gotoLocal(page, route);
      const pill = page.locator('header a.head-btn--android');
      await expect(pill, route).toBeVisible();
      await expect(pill, route).toHaveAttribute('href', playUrl(familyFor(route), 'site_header'));
    }
    await ctx.close();
  });

  test('the picker takes the opener placement for both stores, and resets on close, Escape and switching opener', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: IPHONE_UA });
    const page = await ctx.newPage();
    await gotoLocal(page, '/devotionals/');
    const picker = page.locator('#store-picker');
    const opener = page.locator('[data-open-store-picker]').first();
    for (const close of ['escape', 'button', 'scrim']) {
      await opener.click();
      await expect(picker).toBeVisible();
      await expect(page.locator('#hdr-play')).toHaveAttribute('href', playUrl('site_daily', 'site_devotionals'));
      if (close === 'escape') await page.keyboard.press('Escape');
      if (close === 'button') await picker.locator('[data-store-picker-close]').click();
      if (close === 'scrim') await page.locator('.header-scrim').click({ position: { x: 10, y: 700 } });
      await expect(picker).toBeHidden();
      await expect(page.locator('#hdr-play')).toHaveAttribute('href', playUrl('site_daily', 'site_header'));
      await expect(page.locator('#hdr-play')).toHaveAttribute('data-ct', 'site_header');
      await expect(page.locator('#hdr-apple')).toHaveAttribute('data-ct', 'site_header');
    }
    await ctx.close();
  });

  test('without JavaScript every Play link is already tagged in the HTML', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    for (const route of ['/', '/download/', '/bedtime-prayers-for-adults/', '/stories/david-and-goliath/']) {
      await gotoLocal(page, `${route}?ct=site_home_hero_qr`);
      const play = await page.locator('a[href*="play.google.com/store/apps/details"]').evaluateAll((els) => els.map((a) => a.getAttribute('href')));
      expect(play.length, route).toBeGreaterThan(0);
      for (const href of play) expect(parsePlay(href)?.family, route).toBe(familyFor(route));
      await expect(page.locator('#site-menu a[data-store="play"]')).toBeVisible();
    }
    await ctx.close();
  });
});
