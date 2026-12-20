// Official App Store and Google Play badges on the English site: unmodified
// artwork, App Store first, at least 40px tall, platform-specific where a phone
// already shows its own store, both stores wherever a visitor chooses, the
// trademark credit in the English footer, and nothing on Spanish pages.
import { expect, test } from '@playwright/test';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { appleFamilyFor, playUrlFor } from './play-links.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'dist');
const BADGES = {
  apple: { src: '/assets/badges/app-store.svg', sha: 'a26fc5b38380272c92e9019a2eb8b45542a66814b3e2b203772db8904b9fb99f' },
  play: { src: '/assets/badges/google-play.svg', sha: '4ffa4c7edd2f10b297ca4de2131eddaa00d03b2278d1e178fe512920d824ca34' },
};
const CREDIT = 'Apple and the Apple logo are trademarks of Apple Inc., registered in the U.S. and other countries and regions. App Store is a service mark of Apple Inc. Google Play and the Google Play logo are trademarks of Google LLC.';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

function listHtml(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? listHtml(p) : p.endsWith('.html') ? [p] : [];
  });
}
const pages = listHtml(dist).map((file) => ({ file, rel: path.relative(dist, file), html: fs.readFileSync(file, 'utf8') }));
const english = pages.filter((p) => /<html lang="en/.test(p.html));
const other = pages.filter((p) => !/<html lang="en/.test(p.html));

async function open(page, route) {
  await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await page.route('https://fonts.gstatic.com/**', (r) => r.abort());
  await page.route('https://static.cloudflareinsights.com/**', (r) => r.abort());
  await page.route(/^https:\/\/(apps\.apple\.com|play\.google\.com)\//, (r) => r.abort());
  await page.goto(route, { waitUntil: 'load' });
}

const visibleBadges = (scope) => scope.locator('a.store-badge').evaluateAll((links) => links
  .filter((a) => a.getClientRects().length > 0)
  .map((a) => {
    const img = a.querySelector('img').getBoundingClientRect();
    const box = a.getBoundingClientRect();
    return { store: a.dataset.store || a.dataset.bannerStore, x: img.x, y: img.y, h: Math.round(img.height), tap: Math.round(box.height), name: a.getAttribute('aria-label') };
  }));

test.describe('store badge artwork and markup', () => {
  test('both badge files are the unmodified official artwork', () => {
    for (const { src, sha } of Object.values(BADGES)) {
      for (const base of [path.join(root, 'public'), dist]) {
        const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(base, src))).digest('hex');
        expect(hash, `${base}${src}`).toBe(sha);
      }
    }
  });

  test('every English badge link uses its own store artwork, keeps an accessible name and lists the App Store first', () => {
    let count = 0;
    for (const { rel, html } of english) {
      const badges = [...html.matchAll(/<a\b([^>]*\bclass="[^"]*\bstore-badge\b[^"]*"[^>]*)>([\s\S]*?)<\/a>/g)];
      for (const [, attrs, inner] of badges) {
        count += 1;
        const store = attrs.match(/data-(?:banner-)?store="(apple|play)"/)?.[1];
        const href = attrs.match(/href="([^"]+)"/)[1];
        expect(store, rel).toBeTruthy();
        expect(inner, rel).toContain(`src="${BADGES[store].src}"`);
        expect(inner.replace(/<img\b[^>]*>/, '').trim(), `${rel} badge has only the artwork`).toBe('');
        expect(attrs, rel).toMatch(/aria-label="[^"]+"/);
        expect(href, rel).toMatch(store === 'apple' ? /^https:\/\/apps\.apple\.com\/app\/apple-store\/id6773492861\?/ : /^https:\/\/play\.google\.com\/store\/apps\/details\?id=uk\.biblebedtime&/);
        expect(attrs, rel).not.toMatch(/\bbtn-(gold|play)\b/);
      }
      for (const pair of html.matchAll(/<div class="store-pair[^"]*"[^>]*>([\s\S]*?)<\/div>/g)) {
        const order = [...pair[1].matchAll(/data-store="(apple|play)"/g)].map((m) => m[1]);
        expect(order, rel).toEqual(['apple', 'play']);
      }
    }
    expect(count).toBeGreaterThan(400);
  });

  test('English pages credit both trademarks in the footer; Spanish and legacy pages carry no badges or credit', () => {
    // Every page that shows a badge credits both marks once, in its footer.
    const withBadges = english.filter(({ html }) => html.includes('/assets/badges/'));
    expect(withBadges.length).toBeGreaterThan(45);
    for (const { rel, html } of withBadges) {
      const footer = html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0] ?? '';
      expect(footer.match(/<p class="footer-marks[^"]*">([^<]+)<\/p>/)?.[1], rel).toBe(CREDIT);
      expect(html.match(/footer-marks/g), rel).toHaveLength(1);
    }
    expect(other.length).toBeGreaterThan(0);
    for (const { rel, html } of other) {
      expect(html, rel).not.toContain('/assets/badges/');
      expect(html, rel).not.toContain('footer-marks');
    }
  });
});

test.describe('store badges on phones', () => {
  for (const [name, ua, width, store] of [
    ['iPhone 320', IPHONE_UA, 320, 'apple'],
    ['Android 320', ANDROID_UA, 320, 'play'],
    ['iPhone 390', IPHONE_UA, 390, 'apple'],
    ['Android 360', ANDROID_UA, 360, 'play'],
  ]) {
    test(`${name}: one 40px platform badge in the sticky header, no brand sub-line and no overflow`, async ({ browser }) => {
      const page = await browser.newPage({ viewport: { width, height: 700 }, userAgent: ua });
      try {
        await open(page, '/');
        const header = await visibleBadges(page.locator('body > header .head-row'));
        expect(header).toHaveLength(1);
        expect(header[0].store).toBe(store);
        expect(header[0].h).toBe(40);
        expect(header[0].tap).toBeGreaterThanOrEqual(44);
        await expect(page.locator('body > header .brand-sub')).toBeHidden();
        const name = page.locator('body > header .brand-name');
        const size = await name.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
        const lines = (await name.boundingBox()).height / size;
        // The wordmark wraps onto two lines only at the narrowest width.
        if (width === 320) expect(lines).toBeGreaterThan(1.6);
        else expect(lines).toBeLessThan(1.6);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
        const row = await page.locator('body > header .head-row').boundingBox();
        expect(Math.round(row.height)).toBe(62);
      } finally {
        await page.close();
      }
    });
  }

  test('the phone menu, chooser and download page offer both badges, App Store first, at 40px', async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 360, height: 800 }, userAgent: ANDROID_UA });
    try {
      await open(page, '/');
      await page.locator('.menu-btn').click();
      const menu = await visibleBadges(page.locator('#site-menu'));
      expect(menu.map((b) => b.store)).toEqual(['apple', 'play']);
      expect(menu.map((b) => b.h)).toEqual([40, 40]);
      expect(menu[0].x).toBeLessThan(menu[1].x);
      await page.keyboard.press('Escape');

      await open(page, '/download/');
      const top = await visibleBadges(page.locator('.dl-chooser-box'));
      expect(top.map((b) => b.store)).toEqual(['apple', 'play']);
      expect(top.map((b) => b.name)).toEqual(['Download Bible Bedtimes on the App Store for iPhone and iPad', 'Get Bible Bedtimes on Google Play for Android']);
      // The lower download row shows both stores on every phone, keeping its old link names.
      const bottom = await visibleBadges(page.locator('[aria-labelledby="dl-prem-heading"] .mob-store-badges'));
      expect(bottom.map((b) => b.store)).toEqual(['apple', 'play']);
      expect(bottom.map((b) => b.name)).toEqual(['App Store', 'Google Play']);
      await expect(page.locator('[aria-labelledby="dl-prem-heading"] .mob-store-badges a[data-store="play"]')).toHaveAttribute('href', playUrlFor('/download/', 'site_download_bottom'));

      await open(page, '/daily-scriptures/');
      await page.locator('[data-open-store-picker]').first().click();
      const picker = await visibleBadges(page.locator('#store-picker'));
      expect(picker.map((b) => b.store)).toEqual(['apple', 'play']);
    } finally {
      await page.close();
    }
  });

  for (const [route, ct] of [['/', 'site_home_final'], ['/devotionals/', 'site_devotionals'], ['/daily-scriptures/', 'site_daily_scriptures']]) {
    test(`${route} lower phone store row follows the platform and keeps ${ct}`, async ({ browser }) => {
      for (const [ua, js, expected] of [
        [IPHONE_UA, true, ['apple']],
        [ANDROID_UA, true, ['play']],
        [undefined, true, ['apple', 'play']],
        [ANDROID_UA, false, ['apple', 'play']],
      ]) {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, userAgent: ua, javaScriptEnabled: js });
        try {
          await open(page, route);
          const row = page.locator('.mob-store-badges');
          await expect(row).toHaveCount(1);
          const shown = await visibleBadges(row);
          expect(shown.map((b) => b.store), `${ua ?? 'unknown'} js=${js}`).toEqual(expected);
          for (const b of shown) {
            expect(b.h).toBe(40);
            expect(b.name).toBe(b.store === 'apple' ? 'App Store' : 'Google Play');
          }
          await expect(row.locator('a[data-store="apple"]')).toHaveAttribute('data-ct', ct);
          await expect(row.locator('a[data-store="play"]')).toHaveAttribute('href', playUrlFor(route, ct));
          expect(new URL(await row.locator('a[data-store="apple"]').getAttribute('href')).searchParams.get('ct')).toBe(appleFamilyFor(route));
        } finally {
          await page.close();
        }
      }
    });
  }

  test('without JavaScript the header falls back to Get the app and the open menu shows both badges', async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 320, height: 700 }, userAgent: IPHONE_UA, javaScriptEnabled: false });
    try {
      await open(page, '/');
      await expect(page.locator('body > header a.head-btn--fallback')).toBeVisible();
      expect((await visibleBadges(page.locator('body > header .head-row'))).length).toBe(0);
      const menu = await visibleBadges(page.locator('#site-menu'));
      expect(menu.map((b) => b.store)).toEqual(['apple', 'play']);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    } finally {
      await page.close();
    }
  });
});

test.describe('store badges on a wide screen', () => {
  test('desktop pairs show the App Store first at 52px and the phone-only rows stay hidden', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 930 });
    for (const route of ['/', '/download/', '/stories/genesis-creation-and-eden/', '/psalms-for-sleep/']) {
      await open(page, route);
      const shown = await visibleBadges(page.locator('main'));
      expect(shown.length, route).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < shown.length; i += 2) {
        expect([shown[i].store, shown[i + 1].store], route).toEqual(['apple', 'play']);
        expect(shown[i].x, route).toBeLessThan(shown[i + 1].x);
        expect(shown[i].h).toBe(52);
        expect(shown[i + 1].h).toBe(52);
      }
      for (const row of await page.locator('.mob-store-badges').all()) await expect(row).toBeHidden();
    }
    // The header keeps Get the app; its chooser holds both badges at 44px.
    await open(page, '/');
    await expect(page.locator('body > header .head-row a.store-badge:visible')).toHaveCount(0);
    await page.locator('[data-store-picker-toggle]').click();
    const picker = await visibleBadges(page.locator('#store-picker'));
    expect(picker.map((b) => [b.store, b.h])).toEqual([['apple', 44], ['play', 44]]);
  });

  test('badges take keyboard focus with a visible outline', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 930 });
    await open(page, '/download/');
    const apple = page.locator('#dl-top-apple');
    await apple.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(apple).toBeFocused();
    const outline = await apple.evaluate((el) => { const s = getComputedStyle(el); return [s.outlineStyle, s.outlineWidth]; });
    expect(outline[0]).not.toBe('none');
    expect(parseFloat(outline[1])).toBeGreaterThanOrEqual(2);
  });
});
