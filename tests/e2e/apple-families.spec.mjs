// Apple campaign families: every English App Store link carries one of seven
// reader-intent families as its ct, chosen by the page it is on (QR scans: the
// page the code was printed on). Locked against the store links built from
// main 2c46896 (tests/fixtures/store-links-2c46896.json): the same placements,
// exactly the same App Store destinations (every link's URL minus ct, header
// included), and byte-for-byte the same Google Play links. Measurement only.
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  APPLE_FAMILIES, APPLE_FAMILY_BY_PLAY, PPID, appleFamilyFor, appleUrl, familyFor, parsePlay, playUrl,
} from './play-links.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'dist');
const before = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/store-links-2c46896.json'), 'utf8'));
// Printed QR codes (route, order, address, artwork hash) and JSON-LD blocks
// (dates normalised) from the main 2c46896 build.
const pinned = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/qr-jsonld-2c46896.json'), 'utf8'));
const APPLE_BASE = 'https://apps.apple.com/app/apple-store/id6773492861';
const CHOOSER = 'https://biblebedtime.uk/download/';
const decode = (v) => v.replaceAll('&amp;', '&');
const sha16 = (v) => crypto.createHash('sha256').update(v).digest('hex').slice(0, 16);
const fileFor = (route) => path.join(dist, route.endsWith('.html') ? route : `${route}index.html`);
// The App Store destination without its campaign token: must not change.
const withoutCt = (href) => { const u = new URL(href); u.searchParams.delete('ct'); return u.toString(); };

function storeLinks(html) {
  const apple = [];
  const play = [];
  for (const m of html.matchAll(/<a\b[^>]*>/g)) {
    const tag = m[0];
    const attr = (name) => { const v = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return v ? decode(v[1]) : null; };
    const href = attr('href') ?? '';
    if (href.startsWith(APPLE_BASE)) {
      const header = ['hdr-apple', 'menu-apple'].includes(attr('id')) || /head-btn--ios/.test(attr('class') ?? '');
      apple.push({ href, placement: attr('data-ct'), header, appleCt: attr('data-apple-ct') });
    } else if (href.startsWith('https://play.google.com/store/apps/details')) {
      play.push(href);
    }
    if (attr('data-picker-apple')) {
      apple.push({ href: attr('data-picker-apple'), placement: attr('data-picker-ct'), header: false, appleCt: null });
      play.push(attr('data-picker-play'));
    }
  }
  return { apple, play };
}

test.describe('Apple campaign families (static)', () => {
  test('108 placement tokens fold into seven families, one per page', () => {
    const seen = new Set();
    let pages = 0;
    for (const [route, was] of Object.entries(before.pages)) {
      const html = fs.readFileSync(fileFor(route), 'utf8');
      const now = storeLinks(html);
      const family = appleFamilyFor(route);
      expect(APPLE_FAMILIES, route).toContain(family);
      expect(now.apple.length, `${route} App Store link count`).toBe(was.apple.length);
      now.apple.forEach((link, i) => {
        const [placement, ppidName] = was.apple[i];
        const want = ppidName ? PPID[ppidName] : undefined;
        expect(link.placement ?? '', `${route} #${i} placement`).toBe(placement);
        expect(link.href, `${route} #${i} ${placement}`).toBe(appleUrl(family, want));
        // The family lives only in the href; no second copy can go stale.
        expect(link.appleCt, `${route} data-apple-ct`).toBeNull();
        seen.add(family);
      });
      pages += 1;
    }
    expect(pages).toBe(53);
    expect([...seen].sort()).toEqual([...APPLE_FAMILIES].sort());
  });

  test('every Google Play link is exactly as built from main', () => {
    let count = 0;
    for (const [route, was] of Object.entries(before.pages)) {
      const now = storeLinks(fs.readFileSync(fileFor(route), 'utf8')).play;
      expect(now.map((href) => { const p = parsePlay(href); return p && [p.family, p.placement]; }), route).toEqual(was.play);
      count += now.length;
    }
    expect(count).toBeGreaterThan(250);
  });

  test('every App Store destination (URL minus ct) is exactly as built from main, header/menu/picker included', () => {
    let n = 0;
    for (const [route, was] of Object.entries(before.pages)) {
      const { apple } = storeLinks(fs.readFileSync(fileFor(route), 'utf8'));
      apple.forEach((link, i) => {
        const [placement, ppidName] = was.apple[i];
        // The main build's link was the placement link: same pt, ppid and mt, ct = placement.
        const mainHref = placement ? `${APPLE_BASE}?pt=128800181&ct=${placement}${ppidName ? `&ppid=${PPID[ppidName]}` : ''}&mt=8` : null;
        if (mainHref) expect(withoutCt(link.href), `${route} #${i}`).toBe(withoutCt(mainHref));
        if (link.header) expect(new URL(link.href).searchParams.get('ppid'), `${route} header`).toBeNull();
        n += 1;
      });
    }
    expect(n).toBeGreaterThan(250);
  });

  test('printed QR codes keep their exact address, artwork and position on every page', () => {
    const htmlRoutes = (dir, base = '/') => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      if (e.isDirectory()) return htmlRoutes(path.join(dir, e.name), `${base}${e.name}/`);
      if (!e.name.endsWith('.html')) return [];
      return [e.name === 'index.html' ? base : `${base}${e.name}`];
    });
    const now = {};
    for (const route of htmlRoutes(dist)) {
      const html = fs.readFileSync(fileFor(route), 'utf8');
      const marks = [...html.matchAll(/data-qr-link="([^"]+)"/g)];
      if (!marks.length) continue;
      now[route] = marks.map((m, i) => {
        const end = i + 1 < marks.length ? marks[i + 1].index : html.length;
        const svg = html.slice(m.index + m[0].length, end).match(/<svg\b[^>]*aria-label="QR code[^"]*"[\s\S]*?<\/svg>/);
        let art = svg ? sha16([...svg[0].matchAll(/<path d="([^"]+)"/g)].map((p) => p[1]).join('')) : null;
        const tag = html.slice(html.lastIndexOf('<', m.index), m.index);
        const img = tag.match(/^<img src="([^"]+)"/);
        if (img && !art) art = `${img[1]}#${sha16(fs.readFileSync(path.join(dist, img[1].replace(/^\//, ''))))}`;
        return [decode(m[1]), art];
      });
    }
    expect(now).toEqual(pinned.qr);
    expect(Object.values(now).flat()).toHaveLength(19);
    expect(new Set(Object.values(now).flat().map(([link]) => link)).size).toBe(13);
  });

  test('no App Store link carries a second copy of its campaign token', () => {
    for (const route of Object.keys(before.pages)) {
      expect(fs.readFileSync(fileFor(route), 'utf8'), route).not.toContain('data-apple-ct');
    }
  });

  test('the Smart App Banner is unchanged (no campaign data there)', () => {
    const html = fs.readFileSync(fileFor('/bedtime-prayers-for-adults/'), 'utf8');
    expect(html).toContain('<meta name="apple-itunes-app" content="app-id=6773492861">');
    expect(html).not.toContain('affiliate-data');
  });

  test('every JSON-LD block is as built from main apart from its dates', () => {
    const DATE = /"\d{4}-\d{2}-\d{2}(?:T[0-9:.+Z-]*)?"/g;
    const now = {};
    for (const route of Object.keys(pinned.jsonld)) {
      now[route] = [...fs.readFileSync(fileFor(route), 'utf8').matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
        .map((m) => sha16(m[1].replace(DATE, '"DATE"')));
    }
    expect(now).toEqual(pinned.jsonld);
    expect(Object.values(now).flat()).toHaveLength(93);
  });
});

const QR_PLAY_FAMILY = {
  site_home_hero: 'site_home', site_download: 'site_download', site_stories_index: 'site_stories',
  site_guide_psalms_sleep: 'site_guide_psalms_sleep', site_guide_sleep_stories: 'site_guide_sleep_stories',
  site_guide_prayers: 'site_guide_prayers', site_guide_verses_sleep: 'site_guide_verses_sleep',
  site_compare: 'site_compare', site_kids: 'site_kids',
};

test.describe('Apple campaign families (browser)', () => {
  test.beforeEach(async ({ page }) => {
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  });

  test('all 13 printed QR tokens still work: App Store credits the printed page, Play keeps the token', async ({ page }) => {
    expect(Object.keys(before.qr)).toHaveLength(13);
    for (const [ct, ppidName] of Object.entries(before.qr)) {
      await page.goto(`/download/?ct=${ct}`);
      const playFamily = QR_PLAY_FAMILY[ct.replace(/(_t)?_qr$/, '')];
      const want = appleUrl(APPLE_FAMILY_BY_PLAY[playFamily], ppidName ? PPID[ppidName] : undefined);
      const apple = await page.locator('a[data-store="apple"], a[data-banner-store="apple"]').evaluateAll((els) => els.map((a) => [a.getAttribute('href'), a.getAttribute('data-ct')]));
      expect(apple.length, ct).toBeGreaterThanOrEqual(6);
      for (const [href, placement] of apple) {
        expect(href, ct).toBe(want);
        expect(placement, ct).toBe(ct);
      }
      const play = await page.locator('a[data-store="play"], a[data-banner-store="play"]').evaluateAll((els) => els.map((a) => a.getAttribute('href')));
      for (const href of play) expect(href, ct).toBe(playUrl(playFamily, ct));
      expect(await page.locator('[data-apple-ct]').count(), ct).toBe(0);
    }
  });

  test('after a QR scan the header picker opens and closes on the QR links (no stale metadata)', async ({ browser }) => {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      userAgent: 'Mozilla/5.0 (Linux; U; Unknown phone) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36',
    });
    const page = await ctx.newPage();
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    for (const [ct, ppidName] of Object.entries(before.qr)) {
      await page.goto(`/download/?ct=${ct}`);
      const playFamily = QR_PLAY_FAMILY[ct.replace(/(_t)?_qr$/, '')];
      const want = appleUrl(APPLE_FAMILY_BY_PLAY[playFamily], ppidName ? PPID[ppidName] : undefined);
      const picker = page.locator('#store-picker');
      const toggle = page.locator('[data-store-picker-toggle]');
      for (let round = 0; round < 2; round += 1) {
        await toggle.click();
        await expect(picker, ct).toBeVisible();
        await expect(picker.locator('#hdr-apple'), ct).toHaveAttribute('href', want);
        await expect(picker.locator('#hdr-apple'), ct).toHaveAttribute('data-ct', ct);
        await expect(picker.locator('#hdr-play'), ct).toHaveAttribute('href', playUrl(playFamily, ct));
        await picker.locator('[data-store-picker-close]').click();
        await expect(picker, ct).toBeHidden();
        await expect(picker.locator('#hdr-apple'), ct).toHaveAttribute('href', want);
        await expect(picker.locator('#hdr-apple'), ct).toHaveAttribute('data-ct', ct);
      }
      expect(await page.locator('[data-apple-ct]').count(), ct).toBe(0);
    }
    await ctx.close();
  });

  test('family names and unknown tokens arriving as ?ct= change nothing', async ({ page }) => {
    for (const ct of ['site_prayers', 'site_download', 'site_header', 'yt_en_video', 'SITE_HOME_HERO_QR']) {
      await page.goto(`/download/?ct=${encodeURIComponent(ct)}`);
      await expect(page.locator('#dl-top-apple')).toHaveAttribute('href', appleUrl('site_download'));
      await expect(page.locator('#dl-top-apple')).toHaveAttribute('data-ct', 'site_download_top');
      await expect(page.locator('#dl-top-play')).toHaveAttribute('href', playUrl('site_download', 'site_download_top'));
      expect(await page.evaluate(() => document.documentElement.dataset.qrCt ?? null), ct).toBeNull();
    }
  });

  test('page-aware phone header, picker and menu on each guide', async ({ browser }) => {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    });
    const page = await ctx.newPage();
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    for (const [route, family] of [
      ['/bedtime-prayers-for-adults/', 'site_prayers'],
      ['/bible-sleep-stories/', 'site_sleep_stories'],
      ['/psalms-for-sleep/', 'site_psalms_verses'],
      ['/bible-verses-for-sleep/', 'site_psalms_verses'],
      ['/bible-bedtime-stories-for-kids/', 'site_kids'],
      ['/stories/psalm-23-the-shepherd/', 'site_stories'],
      ['/', 'site_home'],
    ]) {
      await page.goto(route);
      // Header destination unchanged (default page, no ppid); only ct follows the page.
      const want = appleUrl(family);
      await expect(page.locator('header a.head-btn--ios'), route).toBeVisible();
      await expect(page.locator('header a.head-btn--ios'), route).toHaveAttribute('href', want);
      await expect(page.locator('#hdr-apple'), route).toHaveAttribute('href', want);
      await expect(page.locator('#menu-apple'), route).toHaveAttribute('href', want);
      await expect(page.locator('#hdr-play'), route).toHaveAttribute('href', playUrl(familyFor(route), 'site_header'));
    }
    await ctx.close();
  });
});
