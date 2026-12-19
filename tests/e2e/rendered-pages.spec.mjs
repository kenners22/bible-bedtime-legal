import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import lighthouse from 'lighthouse';
import { chromium } from 'playwright';
import { headerAppleUrlFor, playUrlFor } from './play-links.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const baselineDir = path.join(root, 'tests/baseline');
const localOrigin = 'http://127.0.0.1:18765';

const astroRoutes = [
  '/',
  '/bible-stories/',
  '/daily-scriptures/',
  '/devotionals/',
  '/about/',
  '/download/',
  '/bible-sleep-stories/',
  '/bible-verses-for-sleep/',
  '/psalms-for-sleep/',
  '/bedtime-prayers-for-adults/',
  '/bible-bedtime-stories-for-kids/',
  '/christian-sleep-app-comparison/',
  '/stories/',
  '/stories/genesis-creation-and-eden/',
  '/stories/jesus-calms-the-storm/',
  '/stories/daniel-lions-den/',
  '/stories/rest-listening-and-peace-1-hour/',
  '/support/',
  '/404.html',
  '/terms/',
  '/privacy/',
  '/privacy/bible-bedtimes-android/',
  '/privacy/bible-bedtimes-ios/',
  '/privacy/bible-bedtime-espanol-ios/',
];
const englishChromeRoutes = astroRoutes.filter((route) => route !== '/privacy/bible-bedtime-espanol-ios/');
const allRoutes = [...astroRoutes, '/app/', '/platform-info/', '/callback/'];
const viewports = [
  { width: 320, height: 800 },
  { width: 360, height: 800 },
  { width: 375, height: 900 },
  { width: 768, height: 1024 },
  { width: 1280, height: 900 },
  { width: 1440, height: 1000 },
];

function safeName(route) {
  return route === '/' ? 'home' : route.replace(/^\/|\/$/g, '').replaceAll('/', '-');
}

async function gotoLocal(page, route) {
  await page.route('https://fonts.googleapis.com/**', (requestRoute) => requestRoute.abort());
  await page.route('https://fonts.gstatic.com/**', (requestRoute) => requestRoute.abort());
  await page.route('https://static.cloudflareinsights.com/**', (requestRoute) => requestRoute.abort());
  await page.goto(route, { waitUntil: 'domcontentloaded' });
}

test.describe('rendered pages', () => {
  for (const route of allRoutes) {
    for (const viewport of viewports) {
      test(`${route} has no horizontal scrollbar at ${viewport.width}px`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await gotoLocal(page, route);

        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));

        expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

        // On a phone the header's menu button sits wholly inside the page.
        const menuButton = page.locator('body > header .menu-btn');
        if (viewport.width < 1024 && await menuButton.count()) {
          const box = await menuButton.boundingBox();
          expect(box.x + box.width, 'menu button right edge').toBeLessThanOrEqual(overflow.clientWidth);
          expect(Math.round(box.height)).toBeGreaterThanOrEqual(44);
        }

        // Baselines are only rewritten on demand (UPDATE_BASELINE=1 npm test),
        // never as a side effect of a normal run.
        if ([375, 768, 1280].includes(viewport.width) && process.env.UPDATE_BASELINE) {
          await page.screenshot({
            path: path.join(baselineDir, `${safeName(route)}-${viewport.width}.png`),
            fullPage: true,
          });
        }
      });
    }
  }

  for (const viewport of [{ width: 375, height: 812 }, { width: 1280, height: 900 }]) {
    test(`home hero shows the store action above the fold and real app screens at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await gotoLocal(page, '/');

      if (viewport.width < 1024) {
        const headerBtn = page.locator('body > header a.head-btn--fallback');
        await expect(headerBtn).toBeVisible();
        expect((await headerBtn.boundingBox()).y + (await headerBtn.boundingBox()).height).toBeLessThanOrEqual(viewport.height);
        // The hero's former "Need the other store?" row is gone; the header and menu cover both stores.
        await expect(page.locator('[data-open-store-picker]')).toHaveCount(0);
        const phone = page.locator('.hero-phone-mobile img[src="/assets/app/app-tonight-20261204.webp"]');
        await expect(phone).toBeVisible();
        expect(await phone.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
      } else {
        const appleCta = page.locator('main #hero-apple');
        const playCta = page.locator('main #hero-play');
        await expect(appleCta).toBeVisible();
        await expect(playCta).toBeVisible();
        expect((await appleCta.boundingBox()).y + (await appleCta.boundingBox()).height).toBeLessThanOrEqual(viewport.height);
        const phone = page.locator('.hero-phones-desktop img[src="/assets/app/app-tonight-20261204.webp"]');
        await expect(phone).toBeVisible();
        expect(await phone.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
      }
    });
  }

  test('the download page shows a picture of the app kept on this site', async ({ page }) => {
    const external = [];
    page.on('request', (request) => {
      if (request.resourceType() === 'image' && !request.url().startsWith(localOrigin)) external.push(request.url());
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoLocal(page, '/download/');

    const preview = page.locator('main img[src="/assets/app/app-tonight-20261204.webp"]');
    await expect(preview).toBeVisible();
    expect(await preview.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
    expect(external).toEqual([]);
  });

  test('Astro pages share the same header and footer chrome', async ({ page }) => {
    const snapshots = [];

    for (const route of englishChromeRoutes) {
      await gotoLocal(page, route);
      snapshots.push({
        route,
        header: await page.locator('body > header').evaluate((element) =>
          // Only the Play page family differs between pages; androidHref below checks it exactly.
          element.innerHTML.replace(/\s+aria-current="page"/g, '').replace(/(utm_campaign(?:%3D|=))site_[a-z_]+/g, '$1FAMILY').replace(/(ct=|data-apple-ct=")site_[a-z_]+/g, '$1FAMILY').replace(/&amp;ppid=[0-9a-f-]+/g, '').replace(/\s+/g, ' ').trim()),
        footer: await page.locator('body > footer').evaluate((element) => element.innerHTML.replace(/\s+/g, ' ').trim()),
        logo: await page.locator('body > header img').first().getAttribute('src'),
        name: await page.locator('body > header .brand-name').textContent(),
        navLinks: await page.locator('body > header nav[aria-label="Primary"] a').evaluateAll((links) => links.map((link) => link.getAttribute('href'))),
        fallbackHref: await page.locator('body > header > div > a.head-btn--fallback').getAttribute('href'),
        iosHref: await page.locator('body > header > div > a.head-btn--ios').getAttribute('href'),
        androidHref: await page.locator('body > header > div > a.head-btn--android').getAttribute('href'),
      });
    }

    for (const snapshot of snapshots) {
      expect(snapshot.header, snapshot.route).toBe(snapshots[0].header);
      expect(snapshot.footer, snapshot.route).toBe(snapshots[0].footer);
      expect(snapshot.logo, snapshot.route).toBe('/assets/bible-bedtimes-mark-20261127.webp');
      expect(snapshot.name, snapshot.route).toBe('Bible Bedtimes');
      expect(snapshot.navLinks, snapshot.route).toEqual([
        '/bible-stories/',
        '/daily-scriptures/',
        '/devotionals/',
        '/download/',
        '/about/',
      ]);
      expect(snapshot.fallbackHref, snapshot.route).toBe('/download/');
      // Story pages open their story's custom product page (checked in apple-families.spec.mjs); compare the rest.
      const storyPage = /^\/stories\/[^/]+\/$/.test(snapshot.route);
      expect(storyPage ? snapshot.iosHref.replace(/&ppid=[0-9a-f-]+/, '') : snapshot.iosHref, snapshot.route).toBe(headerAppleUrlFor(snapshot.route));
      // The header pill credits the page it sits on (a guide's header, that guide).
      expect(snapshot.androidHref, snapshot.route).toBe(playUrlFor(snapshot.route, 'site_header'));
    }
  });

  for (const route of allRoutes) {
    test(`${route} has no serious or critical axe violations`, async ({ page }) => {
      await gotoLocal(page, route);
      const results = await new AxeBuilder({ page }).analyze();
      const blocking = results.violations.filter((violation) => (
        violation.impact === 'serious' || violation.impact === 'critical'
      ));
      expect(blocking).toEqual([]);
    });
  }

  for (const route of ['/', '/download/', '/devotionals/', '/daily-scriptures/']) {
    test(`${route} has no serious or critical axe violations at 390px`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await gotoLocal(page, route);
      const results = await new AxeBuilder({ page }).analyze();
      const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(blocking).toEqual([]);
      if (route === '/') {
        await page.locator('[data-store-picker-toggle]').click();
        const pickerResults = await new AxeBuilder({ page }).analyze();
        expect(pickerResults.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
        await page.keyboard.press('Escape');
        await page.locator('.menu-btn').click();
        const menuResults = await new AxeBuilder({ page }).analyze();
        expect(menuResults.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
      }
    });
  }
});

test.describe.serial('lighthouse desktop audits', () => {
  test('accessibility is at least 95 and performance is at least 90', async () => {
    // One audit per route, run in turn: allow about ten seconds a route.
    test.setTimeout(allRoutes.length * 10_000);
    const port = 9223;
    const browser = await chromium.launch({
      args: [`--remote-debugging-port=${port}`],
    });
    const failures = [];

    try {
      for (const route of allRoutes) {
        const result = await lighthouse(`${localOrigin}${route}`, {
          port,
          output: 'json',
          logLevel: 'error',
          onlyCategories: ['accessibility', 'performance'],
          blockedUrlPatterns: ['*://static.cloudflareinsights.com/*'],
          formFactor: 'desktop',
          screenEmulation: {
            mobile: false,
            width: 1350,
            height: 940,
            deviceScaleFactor: 1,
            disabled: false,
          },
        });
        const categories = result.lhr.categories;
        const accessibility = Math.round(categories.accessibility.score * 100);
        const performance = Math.round(categories.performance.score * 100);

        if (accessibility < 95) failures.push(`${route}: accessibility ${accessibility}`);
        if (performance < 90) failures.push(`${route}: performance ${performance}`);
      }
    } finally {
      await browser.close();
    }

    expect(failures).toEqual([]);
  });
});
