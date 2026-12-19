// Apple campaign families: every English App Store link carries one of seven
// reader-intent families as its ct, chosen by the page it is on (QR scans: the
// page the code was printed on). Locked against the store links built from
// main 2c46896 (tests/fixtures/store-links-2c46896.json): the same placements,
// the same custom product pages (the header now opens the page's own), and
// byte-for-byte the same Google Play links.
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {
  APPLE_FAMILIES, APPLE_FAMILY_BY_PLAY, HEADER_PPID_BY_ROUTE, PPID, appleFamilyFor, appleUrl, familyFor, parsePlay, playUrl,
} from './play-links.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'dist');
const before = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/store-links-2c46896.json'), 'utf8'));
const APPLE_BASE = 'https://apps.apple.com/app/apple-store/id6773492861';
const CHOOSER = 'https://biblebedtime.uk/download/';
const decode = (v) => v.replaceAll('&amp;', '&');
const fileFor = (route) => path.join(dist, route.endsWith('.html') ? route : `${route}index.html`);
const STORY_PPID = (route, html) => {
  // A story page's header opens its story's page: the same ppid as its body buttons.
  const body = [...html.matchAll(/<a\b[^>]*>/g)].map((m) => m[0])
    .filter((t) => t.includes(`href="${APPLE_BASE}`) && !t.includes('data-ct="site_header"'));
  return new URL(decode(body[0].match(/href="([^"]+)"/)[1])).searchParams.get('ppid') ?? undefined;
};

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
      const headerPpid = route.startsWith('/stories/') && route !== '/stories/' ? STORY_PPID(route, html) : HEADER_PPID_BY_ROUTE[route];
      now.apple.forEach((link, i) => {
        const [placement, ppidName] = was.apple[i];
        const want = link.header ? headerPpid : (ppidName ? PPID[ppidName] : undefined);
        expect(link.placement ?? '', `${route} #${i} placement`).toBe(placement);
        expect(link.href, `${route} #${i} ${placement}`).toBe(appleUrl(family, want));
        if (link.appleCt !== null) expect(link.appleCt, `${route} data-apple-ct`).toBe(family);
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

  test('custom product pages: body buttons unchanged; the header opens the page’s own', () => {
    for (const [route, page] of Object.entries(HEADER_PPID_BY_ROUTE)) {
      const { apple } = storeLinks(fs.readFileSync(fileFor(route), 'utf8'));
      const headerLinks = apple.filter((l) => l.header);
      expect(headerLinks.length, route).toBe(3);
      for (const l of headerLinks) expect(new URL(l.href).searchParams.get('ppid'), route).toBe(page);
      const bodyPpids = new Set(apple.filter((l) => !l.header).map((l) => new URL(l.href).searchParams.get('ppid')));
      expect(bodyPpids.has(page), `${route} header matches a body ppid`).toBe(true);
    }
    // Pages without a custom product page keep the default page in the header.
    for (const route of ['/', '/download/', '/about/', '/bible-stories/', '/daily-scriptures/', '/devotionals/', '/stories/genesis-creation-and-eden/']) {
      const { apple } = storeLinks(fs.readFileSync(fileFor(route), 'utf8'));
      for (const l of apple.filter((x) => x.header)) expect(new URL(l.href).searchParams.get('ppid'), route).toBeNull();
    }
  });

  test('printed QR codes keep their exact /download/?ct= addresses', () => {
    for (const route of Object.keys(before.pages)) {
      const html = fs.readFileSync(fileFor(route), 'utf8');
      for (const m of html.matchAll(/data-qr-link="([^"]+)"/g)) {
        const ct = new URL(decode(m[1])).searchParams.get('ct');
        expect(decode(m[1]), route).toBe(`${CHOOSER}?ct=${ct}`);
        expect(Object.keys(before.qr), route).toContain(ct);
      }
    }
  });

  test('the Smart App Banner and structured data are unchanged (no campaign data there)', () => {
    const html = fs.readFileSync(fileFor('/bedtime-prayers-for-adults/'), 'utf8');
    expect(html).toContain('<meta name="apple-itunes-app" content="app-id=6773492861">');
    expect(html).not.toContain('affiliate-data');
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
    }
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
    for (const [route, family, ppid] of [
      ['/bedtime-prayers-for-adults/', 'site_prayers', PPID.adults],
      ['/bible-sleep-stories/', 'site_sleep_stories', PPID.adults],
      ['/psalms-for-sleep/', 'site_psalms_verses', PPID.psalms],
      ['/bible-verses-for-sleep/', 'site_psalms_verses', PPID.daily],
      ['/bible-bedtime-stories-for-kids/', 'site_kids', PPID.families],
      ['/stories/psalm-23-the-shepherd/', 'site_stories', PPID.psalms],
      ['/', 'site_home', undefined],
    ]) {
      await page.goto(route);
      const want = appleUrl(family, ppid);
      await expect(page.locator('header a.head-btn--ios'), route).toBeVisible();
      await expect(page.locator('header a.head-btn--ios'), route).toHaveAttribute('href', want);
      await expect(page.locator('#hdr-apple'), route).toHaveAttribute('href', want);
      await expect(page.locator('#menu-apple'), route).toHaveAttribute('href', want);
      await expect(page.locator('#hdr-play'), route).toHaveAttribute('href', playUrl(familyFor(route), 'site_header'));
    }
    await ctx.close();
  });
});
