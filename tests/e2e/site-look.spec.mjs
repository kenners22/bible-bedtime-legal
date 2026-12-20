// The site's one look: the full name in the header, a header that stays put
// with a menu on a phone, one wording for download buttons, one cream card a
// page, story paintings, the comparison table and the download page.
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'dist');
import { PLAY_LISTING, appleFamilyFor, familyFor, headerAppleUrlFor, parsePlay, playUrl, playUrlFor } from './play-links.mjs';
const PLAY_URL = playUrl('site_home', 'site_header');
const CHOOSER_URL = 'https://biblebedtime.uk/download/';
// The home page's header App Store link: placement site_header, Apple family site_home.
const HEADER_APPLE_URL = headerAppleUrlFor('/');
const TRIAL_NOTE = 'Three stories stay free. Premium has a 14\u2011day free trial for eligible new subscribers, then £4.99 a month or £34.99 a year unless you cancel.';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'src/data/catalog-snapshot.json'), 'utf8'));
const read = (rel) => fs.readFileSync(path.join(dist, rel), 'utf8');
const decode = (text) =>
  text.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&ldquo;/g, '“').replace(/&rdquo;/g, '”').replace(/&rsquo;/g, '’').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const textOf = (html) => decode(html.replace(/<script.*?<\/script>/gs, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');

function listHtml(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? listHtml(p) : p.endsWith('.html') ? [p] : [];
  });
}
const legacy = /[\\/](app|platform-info|callback|meta-ads-oauth)[\\/]index\.html$/;
const englishPages = listHtml(dist)
  .filter((f) => !legacy.test(f))
  .filter((f) => !f.endsWith(path.join('childrens-stories', 'index.html')))
  .filter((f) => /<html lang="en/.test(fs.readFileSync(f, 'utf8')));

async function gotoLocal(page, route) {
  await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await page.route('https://fonts.gstatic.com/**', (r) => r.abort());
  await page.route('https://static.cloudflareinsights.com/**', (r) => r.abort());
  await page.goto(route, { waitUntil: 'domcontentloaded' });
}

test.describe('header', () => {
  test('every English page names "Bible Bedtimes" in the header, on one line', async ({ page }) => {
    expect(englishPages.length).toBeGreaterThan(45);
    for (const file of englishPages) {
      const html = fs.readFileSync(file, 'utf8');
      const header = html.match(/<header[\s\S]*?<\/header>/)[0];
      expect(textOf(header.match(/<span class="brand-name[^"]*"[^>]*>([\s\S]*?)<\/span>/)[0]).trim(), path.relative(dist, file)).toBe('Bible Bedtimes');
      expect(header, path.relative(dist, file)).not.toMatch(/Bible<br/);
    }
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await gotoLocal(page, '/psalms-for-sleep/');
      const name = page.locator('body > header .brand-name');
      const box = await name.boundingBox();
      const lineHeight = await name.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(box.height, `name height at ${width}`).toBeLessThan(lineHeight * 1.6);
    }
  });

  test('the header stays at the top of the screen at 375 wide', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await gotoLocal(page, '/psalms-for-sleep/');
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 2500); });
    const box = await page.locator('body > header').boundingBox();
    expect(box.y).toBe(0);
    expect(Math.round((await page.locator('body > header > div').first().boundingBox()).height)).toBe(62);
    const fallback = page.locator('body > header a.head-btn--fallback');
    await expect(fallback).toBeInViewport();
    await expect(fallback).toHaveText('Get the app');
    await expect(fallback).toHaveAttribute('href', '/download/');
  });

  test('the integrated sticky phone banner shows App Store on iPhone, Google Play on Android, and Get the app on unknown devices', async ({ browser }) => {
    const cases = [
      { ua: IPHONE_UA, width: 390, platform: 'ios', visible: '.head-btn--ios', label: 'Download Bible Bedtimes on the App Store', href: HEADER_APPLE_URL },
      { ua: ANDROID_UA, width: 390, platform: 'android', visible: '.head-btn--android', label: 'Get Bible Bedtimes on Google Play', href: PLAY_URL },
      { ua: ANDROID_UA, width: 320, platform: 'android', visible: '.head-btn--android', label: 'Get Bible Bedtimes on Google Play', href: PLAY_URL },
      { ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36', width: 390, platform: 'other', visible: '.head-btn--fallback', label: 'Get the app', href: '/download/' },
    ];
    for (const c of cases) {
      const ctx = await browser.newContext({ viewport: { width: c.width, height: 844 }, userAgent: c.ua });
      const page = await ctx.newPage();
      await gotoLocal(page, '/');
      expect(await page.evaluate(() => document.documentElement.dataset.platform), c.platform).toBe(c.platform);
      const visibleBtns = page.locator('body > header .head-row > a.head-btn:visible');
      await expect(visibleBtns, `${c.platform}@${c.width}`).toHaveCount(1);
      const btn = page.locator(`body > header ${c.visible}`);
      await expect(btn).toBeVisible();
      if (c.platform === 'other') await expect(btn).toHaveText(c.label);
      else {
        await expect(btn).toHaveAccessibleName(c.label);
        const badge = btn.locator('img');
        await expect(badge).toHaveAttribute('src', c.platform === 'ios' ? '/assets/badges/app-store.svg' : '/assets/badges/google-play.svg');
        expect(Math.round((await badge.boundingBox()).height), `${c.platform}@${c.width} badge height`).toBe(40);
        await expect(page.locator('body > header .brand-sub')).toBeHidden();
      }
      await expect(btn).toHaveAttribute('href', c.href);
      expect(Math.round((await btn.boundingBox()).height)).toBeGreaterThanOrEqual(44);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${c.platform}@${c.width} overflow`).toBeLessThanOrEqual(1);
      await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 1800); });
      expect((await page.locator('body > header').boundingBox()).y, `${c.platform}@${c.width} sticky`).toBe(0);
      await ctx.close();
    }
  });

  test('the phone menu opens with the five links and both store buttons, and Escape closes it', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await gotoLocal(page, '/');
    const button = page.locator('body > header .menu-btn');
    const menu = page.locator('#site-menu');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeHidden();

    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(menu).toBeVisible();
    const links = menu.locator('ul a');
    await expect(links).toHaveText(['Bible Stories', 'Daily Scriptures', 'Devotionals', 'App', 'About']);
    expect(await links.evaluateAll((a) => a.map((l) => l.getAttribute('href')))).toEqual(['/bible-stories/', '/daily-scriptures/', '/devotionals/', '/download/', '/about/']);
    for (const box of await links.evaluateAll((a) => a.map((l) => l.getBoundingClientRect().height))) expect(box).toBeGreaterThanOrEqual(48);
    await expect(menu.locator('.site-menu__stores a[data-store="apple"]')).toHaveAttribute('href', HEADER_APPLE_URL);
    await expect(menu.locator('.site-menu__stores a[data-store="play"]')).toHaveAttribute('href', PLAY_URL);
    await expect(links.first()).toBeFocused();
    await expect(page.locator('.header-scrim')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();

    // It works from the keyboard too.
    await page.keyboard.press('Enter');
    await expect(menu).toBeVisible();
    await page.locator('.header-scrim').click({ position: { x: 20, y: 600 } });
    await expect(menu).toBeHidden();
  });

  test('the store picker opens from Get the app on desktop and unknown phones, and from inline chooser links on phones', async ({ browser }) => {
    // Desktop
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      await gotoLocal(page, '/');
      const toggle = page.locator('[data-store-picker-toggle]');
      const picker = page.locator('#store-picker');
      await expect(picker).toBeHidden();
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(picker).toBeVisible();
      await expect(picker.locator('#hdr-apple')).toHaveAttribute('href', HEADER_APPLE_URL);
      await expect(picker.locator('#hdr-play')).toHaveAttribute('href', PLAY_URL);
      await expect(picker.locator('[data-trial-note]')).toHaveText(TRIAL_NOTE);
      await expect(picker.locator('a[href="/download/"]')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(picker).toBeHidden();
      await expect(toggle).toBeFocused();
      await ctx.close();
    }
    // iPhone inline route links preserve each page's placement campaign token; header trigger keeps site_header.
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: IPHONE_UA });
      const page = await ctx.newPage();
      for (const [route, expectedCt] of [
        ['/devotionals/', 'site_devotionals'],
        ['/daily-scriptures/', 'site_daily_scriptures'],
      ]) {
        await gotoLocal(page, route);
        const opener = page.locator('[data-open-store-picker]').first();
        const picker = page.locator('#store-picker');
        await expect(opener).toHaveAttribute('href', '/download/');
        await opener.click();
        await expect(picker).toBeVisible();
        const pickerApple = new URL(await picker.locator('#hdr-apple').getAttribute('href'));
        expect(pickerApple.searchParams.get('ct'), route).toBe(appleFamilyFor(route));
        await expect(picker.locator('#hdr-apple')).toHaveAttribute('data-ct', expectedCt);
        // Google Play follows the same placement, credited to this page's family.
        await expect(picker.locator('#hdr-play')).toHaveAttribute('href', playUrlFor(route, expectedCt));
        await expect(picker.locator('#hdr-play')).toHaveAttribute('data-ct', expectedCt);
        // Sticky iPhone banner stays site_header.
        await expect(page.locator('header a.head-btn--ios')).toHaveAttribute('href', headerAppleUrlFor(route));
        await picker.locator('[data-store-picker-close]').click();
        await expect(picker).toBeHidden();
        // Reset back to site_header when closed, for both stores.
        await expect(picker.locator('#hdr-apple')).toHaveAttribute('href', headerAppleUrlFor(route));
        await expect(picker.locator('#hdr-apple')).toHaveAttribute('data-ct', 'site_header');
        await expect(picker.locator('#hdr-play')).toHaveAttribute('href', playUrlFor(route, 'site_header'));
        await expect(picker.locator('#hdr-play')).toHaveAttribute('data-ct', 'site_header');
      }
      await ctx.close();
    }
    // Unknown phone 390px: an inline route uses its own placement while header Get the app keeps site_header.
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' });
      const page = await ctx.newPage();
      await gotoLocal(page, '/daily-scriptures/');
      await page.locator('[data-open-store-picker]').first().click();
      expect(new URL(await page.locator('#hdr-apple').getAttribute('href')).searchParams.get('ct')).toBe('site_psalms_verses');
      await expect(page.locator('#hdr-apple')).toHaveAttribute('data-ct', 'site_daily_scriptures');
      await expect(page.locator('#hdr-play')).toHaveAttribute('href', playUrlFor('/daily-scriptures/', 'site_daily_scriptures'));
      // Switching straight to the header opener resets both choices to site_header.
      await page.locator('[data-store-picker-toggle]').click();
      await expect(page.locator('#store-picker')).toBeVisible();
      await expect(page.locator('#hdr-apple')).toHaveAttribute('href', headerAppleUrlFor('/daily-scriptures/'));
      await expect(page.locator('#hdr-apple')).toHaveAttribute('data-ct', 'site_header');
      await expect(page.locator('#hdr-play')).toHaveAttribute('href', playUrlFor('/daily-scriptures/', 'site_header'));
      await page.keyboard.press('Escape');
      await expect(page.locator('#store-picker')).toBeHidden();
      await ctx.close();
    }
  });

  test('on a wide screen the five links are in the bar and there is no menu button', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoLocal(page, '/');
    await expect(page.locator('body > header .menu-btn')).toBeHidden();
    await expect(page.locator('body > header nav[aria-label="Primary"] a')).toHaveText(['Bible Stories', 'Daily Scriptures', 'Devotionals', 'App', 'About']);
    const bar = await page.locator('body > header > div').first().boundingBox();
    expect(Math.round(bar.height)).toBe(64);
    const button = await page.locator('body > header a.head-btn--fallback').boundingBox();
    expect(Math.round(button.height)).toBe(48);
  });

  test('footer and menu links are 44px tall or more', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await gotoLocal(page, '/');
    const heights = await page.locator('body > footer a').evaluateAll((links) => links.map((l) => l.getBoundingClientRect().height));
    expect(heights.length).toBeGreaterThan(10);
    for (const h of heights) expect(h).toBeGreaterThanOrEqual(44);
  });
});

test.describe('download buttons', () => {
  test('every store button uses approved wording and goes to a verified store listing or the chooser', () => {
    for (const file of englishPages) {
      const html = fs.readFileSync(file, 'utf8');
      const rel = path.relative(dist, file);
      for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
        const attrs = m[1];
        const href = attrs.match(/href="([^"]+)"/)?.[1]?.replaceAll('&amp;', '&') ?? '';
        const isGold = /class="[^"]*\bbtn-gold\b/.test(attrs);
        const isPlayBtn = /class="[^"]*\bstore-badge--play\b/.test(attrs);
        const isBadge = /class="[^"]*\bstore-badge\b/.test(attrs);
        const toApple = href.startsWith('https://apps.apple.com/app/apple-store/id6773492861');
        const parsedPlay = parsePlay(href);
        // Every Google Play button is tagged, and credited to the page it is on.
        const toPlay = parsedPlay !== null && parsedPlay.family === familyFor(`/${rel}`);
        expect(href, `${rel} untagged Google Play link`).not.toBe(PLAY_LISTING);
        if (href.startsWith('https://play.google.com/store/apps/')) expect(toPlay, `${rel} ${href}`).toBe(true);
        // A badge's words are its official artwork's alt text; its image must be the unmodified file for its store.
        const words = textOf(m[2].replace(/<img\b[^>]*\balt="([^"]*)"[^>]*>/g, ' $1 ')).trim();
        if (isBadge) {
          const src = m[2].match(/<img\b[^>]*\bsrc="([^"]+)"/)?.[1];
          expect(src, `${rel} ${href}`).toBe(isPlayBtn ? '/assets/badges/google-play.svg' : '/assets/badges/app-store.svg');
          expect(isPlayBtn ? toPlay : toApple, `${rel} badge ${href}`).toBe(true);
          expect(attrs, `${rel} badge accessible name`).toMatch(/aria-label="[^"]+"/);
        }

        if (isPlayBtn) {
          expect(toPlay, `${rel} ${href}`).toBe(true);
          expect(words, rel).toMatch(/Google Play/);
          continue;
        }
        if (toPlay) {
          expect(words, rel).toMatch(/Google Play/);
          continue;
        }
        if (!toApple) {
          if (isGold) {
            if (/\bdata-store-picker-toggle\b/.test(attrs)) {
              expect(href, rel).toBe('/download/');
              expect(words, rel).toBe('Get the app');
            } else {
              expect(words, `${rel} ${href}`).not.toMatch(/App Store|Google Play|Get the app|Download/i);
            }
          }
          continue;
        }
        expect(words, `${rel}: "${words}"`).toMatch(/App Store/);
        expect(new URL(href).searchParams.get('ct'), `${rel} ${href}`).toBe(appleFamilyFor(`/${rel}`));
      }
    }
  });
});

test.describe('one cream card a page', () => {
  for (const [route, file, nights] of [
    ['/psalms-for-sleep/', 'psalms-for-sleep/index.html', 6],
    ['/bible-verses-for-sleep/', 'bible-verses-for-sleep/index.html', null],
  ]) {
    test(`${route} has exactly one cream card and puts the other verses on night panels`, async ({ page }) => {
      await gotoLocal(page, route);
      await expect(page.locator('.parchment-card')).toHaveCount(1);
      const html = read(file);
      const figures = [...html.matchAll(/<figure class="([^"]+)"/g)].map((m) => m[1]);
      expect(figures[0]).toContain('parchment-card');
      const night = figures.filter((c) => c.includes('night-panel')).length;
      if (nights) expect(night).toBe(nights);
      else expect(night).toBe(figures.length - 1);
    });
  }

  test('the psalms page has seven psalm chips (with Psalm 23 and Psalm 91 playable) and the app panel right after Psalm 23', () => {
    const html = read('psalms-for-sleep/index.html');
    const jump = html.match(/<nav aria-label="Psalms on this page and samples"[\s\S]*?<\/nav>/)[0];
    const anchors = [...jump.matchAll(/href="#(psalm-\d+)"[^>]*>([^<]+)</g)];
    expect(anchors.map((m) => m[2])).toEqual(['Psalm 4', 'Psalm 23', 'Psalm 91', 'Psalm 121', 'Psalm 131', 'Psalm 139', 'Psalm 62']);
    const playChips = [...jump.matchAll(/data-psalm-chip="([^"]+)"/g)].map((m) => m[1]);
    expect(playChips).toEqual(['psalm-23-the-shepherd', 'psalm-91-under-the-shadow']);
    for (const [, id] of anchors) expect(html).toContain(`id="${id}"`);
    const panel = html.indexOf('<aside class="panel app-panel');
    expect(panel).toBeGreaterThan(html.indexOf('id="psalm-23"'));
    expect(panel).toBeLessThan(html.indexOf('id="psalm-91"'));
    expect(html.match(/<aside class="panel app-panel/g)).toHaveLength(1);
  });

  test('Devotionals and Daily Scriptures put a centred cream Scripture card right after the short intro on phones', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ['/devotionals/', '/daily-scriptures/']) {
      await gotoLocal(page, route);
      const card = page.locator('.parchment-card.scripture-card');
      await expect(card, route).toHaveCount(1);
      await expect(card, route).toBeVisible();
      const box = await card.boundingBox();
      expect(box.y, `${route} card starts above 420px`).toBeLessThan(420);
      expect(box.y + box.height, `${route} card finishes above 650px`).toBeLessThan(650);
      expect(Math.abs((box.x + box.width / 2) - 195), `${route} card centred`).toBeLessThanOrEqual(2);
      await expect(card.locator('.scripture-ornament')).toHaveCount(1);
      await expect(page.locator('.desk-only-stores')).toBeHidden();
    }
  });

  test('no English page has more than one cream card', () => {
    for (const file of englishPages) {
      const html = fs.readFileSync(file, 'utf8');
      expect((html.match(/class="parchment-card/g) ?? []).length, path.relative(dist, file)).toBeLessThanOrEqual(1);
    }
  });
});

test.describe('story pages', () => {
  test('every story page shows its own painting and says where to find it in the app', () => {
    for (const story of catalog.stories) {
      const rel = `stories/${story.id}/index.html`;
      const html = read(rel);
      const text = textOf(html);
      const painting = `/assets/stories/${story.id}-1040-20261127.webp`;
      expect(html, rel).toContain(`src="${painting}"`);
      expect(fs.existsSync(path.join(dist, painting)), painting).toBe(true);
      expect(fs.statSync(path.join(dist, painting)).size, painting).toBeLessThan(125_000);
      expect(html, rel).toContain(`src="/assets/stories/${story.id}-blur-20261127.webp"`);
      expect(text, rel).toContain(`After you install: open Stories and choose ${story.title}.`);
      if (story.access === 'free') expect(text, rel).toContain('One of three complete stories that are free in Bible Bedtimes for iPhone, iPad and Android, with a sleep timer.');
      else expect(text, rel).toContain('Free to download. You can play a 2-minute sample of this story first.');
      // Related stories show their paintings.
      const related = html.match(/<section aria-labelledby="related-heading"[\s\S]*?<\/section>/)[0];
      expect(related.match(/src="\/assets\/stories\/[a-z0-9-]+-480-20261127\.webp"/g), rel).toHaveLength(3);
    }
  });

  test('the painting loads, and sits beside the words on a wide screen and after the buttons on a phone', async ({ page }) => {
    const route = '/stories/genesis-creation-and-eden/';
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoLocal(page, route);
    const art = page.locator('img.story-art');
    await expect(art).toBeVisible();
    await expect.poll(() => art.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
    const wide = await art.boundingBox();
    const h1 = await page.locator('h1').boundingBox();
    expect(wide.x).toBeGreaterThan(h1.x + 400);
    expect(Math.round(wide.width)).toBe(520);

    await page.setViewportSize({ width: 375, height: 812 });
    const narrow = await art.boundingBox();
    const button = await page.locator('.story-b a.store-badge--apple').boundingBox();
    expect(narrow.y).toBeGreaterThan(button.y + button.height);
  });

  test('the stories list shows each story’s painting and keeps its four pills', () => {
    const html = read('stories/index.html');
    for (const story of catalog.stories) expect(html, story.id).toContain(`src="/assets/stories/${story.id}-480-20261127.webp"`);
    const pills = html.match(/<nav aria-label="Story sections"[\s\S]*?<\/nav>/)[0];
    expect([...pills.matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((m) => m[1].trim())).toEqual(['Hour-long listens', 'Old Testament stories', 'New Testament stories', 'Psalms']);
  });
});

test.describe('comparison page', () => {
  test('a table on a wide screen and six cards on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoLocal(page, '/christian-sleep-app-comparison/');
    const table = page.locator('main table');
    await expect(table).toBeVisible();
    await expect(table.locator('thead th')).toHaveText(['App', 'What it is', 'For sleep', 'Price', 'Age rating']);
    await expect(table.locator('tbody tr')).toHaveCount(6);
    await expect(table.locator('tbody tr').first().locator('th')).toContainText('Bible Bedtimes');
    await expect(page.locator('.compare-cards')).toBeHidden();

    await page.setViewportSize({ width: 375, height: 812 });
    await expect(table).toBeHidden();
    await expect(page.locator('.compare-cards > section')).toHaveCount(6);
    await expect(page.locator('.compare-cards > section').first()).toBeVisible();
  });
});

test.describe('download page', () => {
  test('it shows both store buttons on all devices, states the price, and shows a chooser QR on wide screens only', async ({ browser }) => {
    const html = read('download/index.html');
    expect(textOf(html)).toContain(
      '£4.99/month or £34.99/year in the UK. In the US, $4.99/month or $34.99/year is on the App Store only, and Google Play is $5.49/month or $37.99/year. Each plan includes a 14\u2011day free trial. The App Store and Google Play show your local price and renewal terms before you subscribe.',
    );
    expect(textOf(html)).not.toMatch(/£4\.99\s*\/\s*\$4\.99|£34\.99\s*\/\s*\$34\.99/);
    expect(decode(html.match(/data-link="([^"]+)"/)[1])).toBe(`${CHOOSER_URL}?ct=site_download_qr`);

    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await gotoLocal(page, '/download/');
    await expect(page.locator('#dl-top-apple')).toBeVisible();
    await expect(page.locator('#dl-top-play')).toBeVisible();
    await expect(page.locator('#dl-top-play')).toHaveAttribute('href', playUrl('site_download', 'site_download_top'));
    await expect(page.locator('#dl-bot-play')).toHaveAttribute('href', playUrl('site_download', 'site_download_bottom'));
    await expect(page.locator('#hdr-play')).toHaveAttribute('href', playUrl('site_download', 'site_header'));
    // Ordinary /download/: every App Store choice carries the site_download family; placements stay on data-ct.
    for (const [sel, placement] of [['header a.head-btn--ios', 'site_header'], ['#hdr-apple', 'site_header'], ['#menu-apple', 'site_header'],
      ['#dl-top-apple', 'site_download_top'], ['#dl-bot-apple', 'site_download_bottom']]) {
      expect(new URL(await page.locator(sel).first().getAttribute('href')).searchParams.get('ct'), sel).toBe('site_download');
      await expect(page.locator(sel).first()).toHaveAttribute('data-ct', placement);
    }
    const code = page.locator('.scan-card');
    await expect(code).toBeVisible();
    await expect(code).toContainText('On a laptop? Scan with your iPhone or Android camera to open the two-store chooser.');
    await expect.poll(() => code.locator('img').evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);

    // Allowlisted ?ct= QR token updates ALL Apple choices on /download/ (banner, picker, menu, top, bottom)
    // to the printed page's Apple family and custom product page; data-ct and Play keep the QR token.
    for (const [ct, ppid, family, apple] of [
      ['site_home_hero_qr', null, 'site_home', 'site_home'],
      ['site_download_qr', null, 'site_download', 'site_download'],
      ['site_compare_qr', '1d9bac35-aca3-441c-9731-674d291d9b08', 'site_compare', 'site_sleep_stories'],
      ['site_guide_prayers_qr', '1d9bac35-aca3-441c-9731-674d291d9b08', 'site_guide_prayers', 'site_prayers'],
      ['site_guide_prayers_t_qr', '1d9bac35-aca3-441c-9731-674d291d9b08', 'site_guide_prayers', 'site_prayers'],
      ['site_guide_psalms_sleep_t_qr', 'fe89002d-946b-4bc9-b981-d5663935c1bf', 'site_guide_psalms_sleep', 'site_psalms_verses'],
      ['site_kids_qr', '722af402-73d0-48d1-be7f-f50c50aef4bf', 'site_kids', 'site_kids'],
    ]) {
      await gotoLocal(page, `/download/?ct=${ct}`);
      const appleHrefs = await page.locator('a[data-store="apple"], a[data-banner-store="apple"]').evaluateAll((els) => els.map((a) => a.getAttribute('href')));
      expect(appleHrefs.length, ct).toBeGreaterThanOrEqual(6);
      for (const raw of appleHrefs) {
        const u = new URL(raw);
        expect(u.searchParams.get('pt'), ct).toBe('128800181');
        expect(u.searchParams.get('ct'), ct).toBe(apple);
        expect(u.searchParams.get('ppid'), ct).toBe(ppid);
        expect(u.searchParams.get('mt'), ct).toBe('8');
      }
      // Opening and closing the header picker preserves the QR scan token.
      const appleCts = await page.locator('a[data-store="apple"], a[data-banner-store="apple"]').evaluateAll((els) => els.map((a) => a.getAttribute('data-ct')));
      for (const placement of appleCts) expect(placement, ct).toBe(ct);
      await page.locator('[data-store-picker-toggle]').click();
      expect(new URL(await page.locator('#hdr-apple').getAttribute('href')).searchParams.get('ct')).toBe(apple);
      await expect(page.locator('#hdr-play')).toHaveAttribute('href', playUrl(family, ct));
      await page.keyboard.press('Escape');
      expect(new URL(await page.locator('#hdr-apple').getAttribute('href')).searchParams.get('ct')).toBe(apple);
      await expect(page.locator('#hdr-apple')).toHaveAttribute('data-ct', ct);
      // Google Play choices keep the QR's origin page family and token too.
      const playHrefs = await page.locator('a[data-store="play"], a[data-banner-store="play"]').evaluateAll((els) => els.map((a) => a.getAttribute('href')));
      expect(playHrefs.length, ct).toBeGreaterThanOrEqual(6);
      for (const raw of playHrefs) expect(raw, ct).toBe(playUrl(family, ct));
      await expect(page.locator('#hdr-play')).toHaveAttribute('href', playUrl(family, ct));
      await expect(page.locator('#hdr-play')).toHaveAttribute('data-ct', ct);
    }

    await gotoLocal(page, '/download/?ct=evil_token');
    expect(new URL(await page.locator('#dl-top-apple').getAttribute('href')).searchParams.get('ct')).toBe('site_download');
    await expect(page.locator('#dl-top-apple')).toHaveAttribute('data-ct', 'site_download_top');
    await expect(page.locator('#dl-top-play')).toHaveAttribute('href', playUrl('site_download', 'site_download_top'));
    expect(new URL(await page.locator('header a.head-btn--ios').getAttribute('href')).searchParams.get('ct')).toBe('site_download');
    await expect(page.locator('header a.head-btn--ios')).toHaveAttribute('data-ct', 'site_header');

    await page.setViewportSize({ width: 375, height: 812 });
    await expect(code).toBeHidden();
    await expect(page.locator('#dl-top-apple')).toBeVisible();
    await expect(page.locator('#dl-top-play')).toBeVisible();
    await ctx.close();
  });
});

test.describe('a page for a wrong address', () => {
  test('404.html has the site’s header, a way home, and is kept out of search', async ({ page }) => {
    const html = read('404.html');
    expect(html).toContain('<meta name="robots" content="noindex, follow">');
    expect(read('sitemap-0.xml')).not.toContain('404');
    await gotoLocal(page, '/404.html');
    await expect(page.locator('main .eyebrow').first()).toHaveText('Page not found');
    await expect(page.locator('h1')).toHaveText('This page isn’t here.');
    await expect(page.locator('main')).toContainText('The address may be old or mistyped.');
    await expect(page.locator('main a.btn-gold')).toHaveText('Go to the home page');
    await expect(page.locator('main a.btn-gold')).toHaveAttribute('href', '/');
    await expect(page.locator('main a.btn-outline')).toHaveText('All stories');
    await expect(page.locator('main a.btn-outline')).toHaveAttribute('href', '/stories/');
    await expect(page.locator('body > header .brand-name')).toHaveText('Bible Bedtimes');
  });
});

test.describe('verses', () => {
  test('the About and Daily Scriptures bands quote the King James text the site uses elsewhere', () => {
    expect(textOf(read('about/index.html'))).toContain('“Come unto me, all ye that labour and are heavy laden, and I will give you rest.” — Matthew 11:28 (KJV)');
    expect(textOf(read('daily-scriptures/index.html'))).toContain('“This is the day which the LORD hath made; we will rejoice and be glad in it.” — Psalm 118:24 (KJV)');
  });
});

test.describe('after review', () => {
  // Every English page, as the other tests walk them.
  const tapPages = englishPages.map((file) => '/' + path.relative(dist, file).replace(/index\.html$/, '').split(path.sep).join('/'));
  for (const width of [390, 1280]) {
    test(`links, buttons and question rows that stand on their own are 44px tall or more at ${width}px`, async ({ page }) => {
      test.setTimeout(180_000);
      expect(tapPages.length).toBeGreaterThan(45);
      await page.setViewportSize({ width, height: 900 });
      const short = [];
      for (const route of tapPages) {
        await gotoLocal(page, route);
        const found = await page.locator('a[href], button, summary').evaluateAll((links) => links
          // Links inside a sentence are the one exception: a link in a paragraph, or one whose
          // own parent has words of its own beside it. A title alone in a heading or a bullet
          // that is only a link is pressed on its own, so it is checked.
          .filter((a) => {
            if (a.closest('p')) return false;
            const words = [...a.parentElement.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && /\p{L}/u.test(n.textContent));
            return !words;
          })
          .filter((a) => a.getClientRects().length > 0)
          .map((a) => ({ text: `${a.tagName.toLowerCase()} ${a.textContent.trim().slice(0, 40)}`, h: a.getBoundingClientRect().height }))
          .filter((l) => l.h < 43.5));
        for (const l of found) short.push(`${route} "${l.text}" ${Math.round(l.h)}px`);
      }
      expect(short).toEqual([]);
    });
  }

  test('with JavaScript off, the five header links show on a phone and both stores are reachable', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await gotoLocal(page, '/');
    const links = page.locator('#site-menu ul a');
    await expect(links).toHaveText(['Bible Stories', 'Daily Scriptures', 'Devotionals', 'App', 'About']);
    for (const link of await links.all()) await expect(link).toBeVisible();
    await expect(page.locator('#site-menu .site-menu__stores a[data-store="apple"]')).toBeVisible();
    await expect(page.locator('#site-menu .site-menu__stores a[data-store="play"]')).toBeVisible();
    await expect(page.locator('body > header a.head-btn--fallback')).toBeVisible();
    await expect(page.locator('body > header a.head-btn--fallback')).toHaveAttribute('href', '/download/');
    await expect(page.locator('body > header .menu-btn')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

    await gotoLocal(page, '/download/');
    await expect(page.locator('#dl-top-apple')).toBeVisible();
    await expect(page.locator('#dl-top-play')).toBeVisible();
    await context.close();
  });

  test('the home FAQ starts collapsed on phones and opens the first question on desktop', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoLocal(page, '/');
    expect(await page.locator('[data-faq-first]').getAttribute('open')).toBeNull();
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoLocal(page, '/');
    expect(await page.locator('[data-faq-first]').getAttribute('open')).not.toBeNull();
  });

  test('widening the window with the menu open keeps the focus in the header', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoLocal(page, '/');
    await page.locator('body > header .menu-btn').click();
    await expect(page.locator('#site-menu a').first()).toBeFocused();
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.locator('#site-menu')).toBeHidden();
    await expect(page.locator('body > header nav[aria-label="Primary"] a').first()).toBeFocused();
  });

  test('widening the window after the menu link lost focus to the page still lands focus in the header', async ({ page }) => {
    // The browser can hide the menu (wide-layout CSS) and drop its focus to
    // the page before the layout change is reported. Do that drop by hand.
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoLocal(page, '/');
    await page.locator('body > header .menu-btn').click();
    await expect(page.locator('#site-menu a').first()).toBeFocused();
    await page.evaluate(() => document.activeElement.blur());
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    await expect(page.locator('#site-menu')).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.locator('#site-menu')).toBeHidden();
    await expect(page.locator('body > header nav[aria-label="Primary"] a').first()).toBeFocused();
  });

  test('the 404 page has no canonical address', () => {
    const html = read('404.html');
    expect(html).not.toContain('rel="canonical"');
    expect(html).not.toContain('og:url');
    expect(html).toContain('<meta name="robots" content="noindex, follow">');
  });

  test('the scan code script holds the two-store chooser link the download page uses', () => {
    const script = fs.readFileSync(path.join(root, 'scripts/download-qr.sh'), 'utf8');
    const fromScript = script.match(/^url='([^']+)'$/m)[1];
    const fromPage = decode(read('download/index.html').match(/data-link="([^"]+)"/)[1]);
    expect(fromScript).toBe(`${CHOOSER_URL}?ct=site_download_qr`);
    expect(fromPage).toBe(`${CHOOSER_URL}?ct=site_download_qr`);
  });
});

test.describe('targets that stay in their line', () => {
  const spots = [
    ['/bible-verses-for-sleep/', 'nav[aria-label="Jump to a section"] li'],
    ['/bedtime-prayers-for-adults/', 'nav[aria-label="Prayers on this page"] li'],
    ['/', 'section[aria-labelledby="brief-heading"] dt'],
  ];
  for (const width of [390, 1280]) {
    test(`the jump lists and the facts titles keep their layout at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const [route, sel] of spots) {
        await gotoLocal(page, route);
        const rows = await page.locator(sel).evaluateAll((items) => items.map((item) => {
          const a = item.querySelector('a');
          const rects = a ? [...a.getClientRects()] : [];
          const box = a?.getBoundingClientRect();
          const count = item.querySelector('span');
          const words = item.getBoundingClientRect();
          return {
            hasLink: Boolean(a),
            box: box && { top: box.top, bottom: box.bottom, left: box.left, right: box.right, h: box.height },
            lastLineMid: rects.length ? (rects[rects.length - 1].top + rects[rects.length - 1].bottom) / 2 : null,
            countMid: count ? (count.getBoundingClientRect().top + count.getBoundingClientRect().bottom) / 2 : null,
            itemTop: words.top, itemBottom: words.bottom,
          };
        }));
        const linked = rows.filter((r) => r.hasLink);
        expect(linked.length, route).toBeGreaterThan(2);
        for (const r of linked) expect(r.box.h, route).toBeGreaterThanOrEqual(44);
        // No two links' targets overlap.
        for (let i = 0; i < linked.length; i++) for (let j = i + 1; j < linked.length; j++) {
          const a = linked[i].box, b = linked[j].box;
          const overlap = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
          expect(overlap, `${route} items ${i} and ${j}`).toBe(false);
        }
        // A count stays on the line of its question's last words.
        for (const r of linked) if (r.countMid !== null) expect(Math.abs(r.countMid - r.lastLineMid), route).toBeLessThan(4);
        if (route !== '/') {
          // The gap between items is the same whether an item takes one line or two.
          const gaps = rows.slice(1).map((r, i) => Math.round(r.itemTop - rows[i].itemBottom));
          expect(new Set(gaps).size, `${route} gaps ${gaps}`).toBe(1);
        } else {
          // A linked title sits level with an unlinked one in the same row of cards.
          const tops = await page.locator(sel).evaluateAll((items) => items.map((dt) => Math.round(dt.getBoundingClientRect().top)));
          const textTops = await page.locator(sel).evaluateAll((items) => items.map((dt) => {
            const walker = document.createTreeWalker(dt, NodeFilter.SHOW_TEXT);
            let node; while ((node = walker.nextNode()) && !/\p{L}/u.test(node.textContent));
            const r = document.createRange(); r.selectNodeContents(node);
            return Math.round(r.getBoundingClientRect().top - dt.getBoundingClientRect().top);
          }));
          expect(new Set(textTops).size, `facts title offsets ${textTops}`).toBe(1);
          expect(tops.length).toBe(6);
        }
      }
    });
  }

  test('without JavaScript the phone header scrolls away with the page', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await gotoLocal(page, '/stories/genesis-creation-and-eden/');
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 1500); });
    const box = await page.locator('body > header').boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(0);
    await context.close();
  });

  test('the Spanish policy keeps its identifiers whole', () => {
    const html = read('privacy/bible-bedtime-espanol-ios/index.html');
    expect(html).not.toContain('break-all');
    expect(html.match(/<code class="[^"]*break-words[^"]*">/g)).toHaveLength(2);
  });
});

