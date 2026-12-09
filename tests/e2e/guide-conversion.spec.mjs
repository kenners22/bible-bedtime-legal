// Conversion checks for the bedtime prayers and Bible sleep stories pages,
// the post-sample keep-listening bar, site-wide 14-day free trial wording,
// build-time desktop QR codes, and title brand suffixes.
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'dist');
const SHIPPED = 'http://127.0.0.1:18765';
const SAMPLE = 'http://127.0.0.1:18766';
const TRIAL_NOTE =
  'Three stories stay free. Premium has a 14\u2011day free trial for eligible new subscribers, then £4.99 a month or £34.99 a year unless you cancel.';

function listHtml(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const p = path.join(dir, entry.name);
    return entry.isDirectory() ? listHtml(p) : p.endsWith('.html') ? [p] : [];
  });
}

const decode = (text) =>
  text
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/&rsquo;/g, '’')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

const legacy = /[\\/](app|platform-info|callback|meta-ads-oauth)[\\/]index\.html$/;
const englishPages = listHtml(dist)
  .filter((f) => !legacy.test(f))
  .filter((f) => !f.endsWith(path.join('childrens-stories', 'index.html')))
  .filter((f) => /<html lang="en/.test(fs.readFileSync(f, 'utf8')));

async function open(page, origin, route, sounds = []) {
  await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await page.route('https://fonts.gstatic.com/**', (r) => r.abort());
  await page.route('https://static.cloudflareinsights.com/**', (r) => r.abort());
  page.on('request', (r) => {
    if (/\.(m4a|mp3|aac)(\?|$)/.test(r.url())) sounds.push(r.url());
  });
  await page.goto(`${origin}${route}`, { waitUntil: 'load' });
  return sounds;
}

const featuredGuides = [
  {
    route: '/bedtime-prayers-for-adults/',
    storyTitle: 'Psalm 23 — The Shepherd',
    samplePath: '/samples/psalm-23-the-shepherd.m4a',
    free: false,
    ct: 'site_guide_prayers',
    ppid: '1d9bac35-aca3-441c-9731-674d291d9b08',
  },
  {
    route: '/bible-sleep-stories/',
    storyTitle: 'Genesis — Creation and Eden',
    samplePath: '/samples/genesis-creation-and-eden.m4a',
    free: true,
    ct: 'site_guide_sleep_stories',
    ppid: '1d9bac35-aca3-441c-9731-674d291d9b08',
  },
];

test.describe('featured guide pages: sample player, early CTA, and keep-listening bar', () => {
  for (const guide of featuredGuides) {
    test(`${guide.route} shows the sample player and early App Store button in the first screen on a phone, with no audio fetched before play`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const sounds = await open(page, SHIPPED, guide.route);
      await page.waitForTimeout(500);
      expect(sounds).toEqual([]);

      const player = page.locator('[data-sample]');
      await expect(player).toBeVisible();
      await expect(player).toContainText('Hear the first two minutes');
      await expect(player).toContainText(guide.storyTitle);
      await expect(player.locator('audio')).toHaveAttribute('preload', 'none');
      await expect(player.locator('audio')).not.toHaveAttribute('autoplay', /.*/);

      const playerBox = await player.boundingBox();
      expect(playerBox.y + playerBox.height, 'sample player inside first screen at 390x844').toBeLessThanOrEqual(844);

      const earlyCta = page.locator('[data-early-cta] a.btn-gold');
      await expect(earlyCta).toBeVisible();
      const ctaBox = await earlyCta.boundingBox();
      expect(ctaBox.y + ctaBox.height, 'early App Store button inside first screen at 390x844').toBeLessThanOrEqual(844);

      const earlyHref = new URL(await earlyCta.getAttribute('href'));
      expect(earlyHref.searchParams.get('ct')).toBe(guide.ct);
      expect(earlyHref.searchParams.get('ppid')).toBe(guide.ppid);

      // The later AppCta panel stays on the page too.
      await expect(page.locator('aside.app-panel a.btn-gold')).toHaveCount(1);

      // Pressing play fetches the shipped sample and plays; pressing again pauses.
      const playButton = player.locator('button.sample-play');
      await playButton.click();
      await expect(playButton).toHaveAttribute('data-state', 'playing');
      expect(sounds.some((u) => u.endsWith(guide.samplePath))).toBe(true);
      await expect.poll(() => player.locator('audio').evaluate((a) => a.currentTime)).toBeGreaterThan(0);

      await playButton.click();
      await expect(playButton).toHaveAttribute('data-state', 'paused');
    });

    test(`${guide.route} shows a calm, inline, dismissible keep-listening bar when the sample ends`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const sounds = await open(page, SAMPLE, guide.route);
      await page.waitForTimeout(400);
      expect(sounds).toEqual([]);

      const playButton = page.locator('[data-sample] button.sample-play');
      const endedBar = page.locator('[data-sample-ended]');
      const earlyCta = page.locator('[data-early-cta]');
      await expect(endedBar).toBeHidden();
      await expect(earlyCta).toBeVisible();

      // Keyboard play works too.
      await playButton.focus();
      await page.keyboard.press('Enter');
      await expect(playButton).toHaveAttribute('data-state', 'playing');
      await expect(page.locator('.sample-time')).toContainText('Time left:');

      // Wait for the 10-second stand-in sample to finish.
      const expectedCopy = guide.free
        ? 'Keep listening free in the app'
        : 'Hear the whole story in the app with Premium';
      await expect(endedBar).toBeVisible({ timeout: 20_000 });
      await expect(endedBar).toContainText(guide.storyTitle);
      await expect(endedBar).toContainText(expectedCopy);
      if (!guide.free) {
        await expect(endedBar).not.toContainText(/free app/i);
      }
      await expect(endedBar).toContainText(TRIAL_NOTE);
      await expect(page.locator('[data-sample-live]')).toHaveText(`${guide.storyTitle}. ${expectedCopy}.`);

      // While the post-sample bar is open, the early button and trial line hide so they never appear twice.
      await expect(earlyCta).toBeHidden();

      const barLink = endedBar.locator('a.btn-gold');
      await expect(barLink).toHaveText('Download on the App Store');
      const href = new URL(await barLink.getAttribute('href'));
      expect(href.searchParams.get('pt')).toBe('128800181');
      expect(href.searchParams.get('ct')).toBe(`${guide.ct}_end`);
      expect(href.searchParams.get('ct').length).toBeLessThanOrEqual(30);
      expect(href.searchParams.get('ppid')).toBe(guide.ppid);
      expect(href.searchParams.get('mt')).toBe('8');

      // Calm and inline: never a fixed/absolute pop-up covering the text.
      const position = await endedBar.evaluate((el) => getComputedStyle(el).position);
      expect(position).toBe('static');

      // Axe clean while the bar is visible.
      const results = await new AxeBuilder({ page }).analyze();
      const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(blocking).toEqual([]);

      // Dismissible with a >=44px target, returning focus to the play button and restoring the early CTA.
      const dismissBtn = endedBar.locator('[data-sample-dismiss]');
      const dismissBox = await dismissBtn.boundingBox();
      expect(dismissBox.width).toBeGreaterThanOrEqual(44);
      expect(dismissBox.height).toBeGreaterThanOrEqual(44);
      await dismissBtn.click();
      await expect(endedBar).toBeHidden();
      await expect(earlyCta).toBeVisible();
      await expect(playButton).toBeFocused();
    });
  }
});

test.describe('honest 14-day free trial line beside every App Store button', () => {
  test('every built English page puts the shared 14-day trial line with the post-trial price next to every in-page App Store button', async ({ page }) => {
    expect(englishPages.length).toBeGreaterThan(45);
    expect(TRIAL_NOTE).toMatch(/then £4\.99 a month or £34\.99 a year unless you cancel\.$/);

    // Static check across all 50+ built English pages.
    for (const file of englishPages) {
      const rel = path.relative(dist, file);
      const html = fs.readFileSync(file, 'utf8');
      const mainMatch = html.match(/<main[\s\S]*<\/main>/);
      if (!mainMatch) continue;
      const mainHtml = mainMatch[0];
      const appButtons = [...mainHtml.matchAll(/<a\b([^>]*href="https:\/\/apps\.apple\.com\/app\/apple-store\/id6773492861[^"]*"[^>]*)>/g)]
        .filter((m) => /class="[^"]*\bbtn-(gold|outline)\b/.test(m[1]));
      if (appButtons.length === 0) continue;
      expect(mainHtml, `${rel} should include the shared trial note`).toContain(TRIAL_NOTE);
    }

    // Rendered DOM structural check on every primary template route: every main App Store button
    // lives inside a [data-app-cta] block containing a [data-trial-note] with the exact shared wording.
    const routes = [
      '/',
      '/bedtime-prayers-for-adults/',
      '/bible-sleep-stories/',
      '/psalms-for-sleep/',
      '/bible-verses-for-sleep/',
      '/bible-bedtime-stories-for-kids/',
      '/christian-sleep-app-comparison/',
      '/stories/',
      '/stories/genesis-creation-and-eden/',
      '/stories/psalm-23-the-shepherd/',
      '/download/',
      '/about/',
      '/bible-stories/',
      '/daily-scriptures/',
      '/devotionals/',
    ];
    for (const route of routes) {
      await open(page, SHIPPED, route);
      const check = await page.evaluate((expected) => {
        const buttons = [...document.querySelectorAll('main a.btn-gold, main a.btn-outline')]
          .filter((a) => (a.getAttribute('href') || '').startsWith('https://apps.apple.com/app/apple-store/id6773492861'));
        return buttons.map((btn) => {
          const box = btn.closest('[data-app-cta]');
          const note = box?.querySelector('[data-trial-note]')?.textContent?.trim() ?? '';
          return { href: btn.getAttribute('href'), hasBox: Boolean(box), matches: note === expected };
        });
      }, TRIAL_NOTE);
      expect(check.length, `${route} expected at least one main App Store button`).toBeGreaterThan(0);
      for (const item of check) {
        expect(item.hasBox, `${route} ${item.href} missing data-app-cta`).toBe(true);
        expect(item.matches, `${route} ${item.href} missing matching data-trial-note`).toBe(true);
      }
    }
  });

  test('14-day stays on one line at 390px, and story pages keep the trial line after the sample player so the play button stays in the first screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, SHIPPED, '/bedtime-prayers-for-adults/');
    const phraseRects = await page.locator('[data-early-cta] [data-trial-note]').evaluate((el) => {
      const node = el.firstChild;
      const text = node?.textContent ?? '';
      const idx = text.indexOf('14\u2011day');
      if (idx === -1) return -1;
      const range = document.createRange();
      range.setStart(node, idx);
      range.setEnd(node, idx + 6);
      return range.getClientRects().length;
    });
    expect(phraseRects).toBe(1);

    for (const route of ['/stories/genesis-creation-and-eden/', '/stories/psalm-23-the-shepherd/']) {
      await open(page, SHIPPED, route);
      const playBox = await page.locator('[data-sample] .sample-play').boundingBox();
      const sampleBox = await page.locator('[data-sample]').boundingBox();
      const trialBox = await page.locator('.story-trial[data-trial-note]').boundingBox();
      expect(playBox.y + playBox.height, `${route} play button inside first screen at 390x844`).toBeLessThanOrEqual(844);
      expect(trialBox.y, `${route} trial note sits after sample player`).toBeGreaterThanOrEqual(sampleBox.y + sampleBox.height - 1);
    }
  });
});

test.describe('laptop QR codes: built at build time, visible on desktop, hidden at 390', () => {
  const qrRoutes = [
    { route: '/', expectedCt: 'site_home_hero', expectedPpid: null },
    { route: '/bedtime-prayers-for-adults/', expectedCt: 'site_guide_prayers', expectedPpid: '1d9bac35-aca3-441c-9731-674d291d9b08' },
    { route: '/bible-sleep-stories/', expectedCt: 'site_guide_sleep_stories', expectedPpid: '1d9bac35-aca3-441c-9731-674d291d9b08' },
    { route: '/psalms-for-sleep/', expectedCt: 'site_guide_psalms_sleep', expectedPpid: 'fe89002d-946b-4bc9-b981-d5663935c1bf' },
    { route: '/bible-verses-for-sleep/', expectedCt: 'site_guide_verses_sleep', expectedPpid: 'cd4c6bd7-c68c-4dcf-9ae9-35d0a3556df6' },
    { route: '/bible-bedtime-stories-for-kids/', expectedCt: 'site_kids', expectedPpid: '722af402-73d0-48d1-be7f-f50c50aef4bf' },
    { route: '/christian-sleep-app-comparison/', expectedCt: 'site_compare', expectedPpid: '1d9bac35-aca3-441c-9731-674d291d9b08' },
    { route: '/stories/', expectedCt: 'site_stories_index', expectedPpid: '722af402-73d0-48d1-be7f-f50c50aef4bf' },
  ];

  for (const item of qrRoutes) {
    test(`${item.route} shows an inline build-time QR code at 1280 and hides it at 390`, async ({ page }) => {
      const externalImages = [];
      page.on('request', (r) => {
        if (r.resourceType() === 'image' && !r.url().startsWith(SHIPPED)) externalImages.push(r.url());
      });

      await page.setViewportSize({ width: 1280, height: 900 });
      await open(page, SHIPPED, item.route);

      const qrs = page.locator('[data-qr]');
      const count = await qrs.count();
      expect(count, item.route).toBeGreaterThan(0);

      for (let i = 0; i < count; i++) {
        const qr = qrs.nth(i);
        await expect(qr).toBeVisible();
        const svg = qr.locator('svg');
        await expect(svg).toBeVisible();
        const svgBox = await svg.boundingBox();
        expect(svgBox.width).toBeGreaterThanOrEqual(80);
        expect(svgBox.height).toBeGreaterThanOrEqual(80);
        // Inline SVG contains a real path (no remote QR image).
        expect((await svg.locator('path').getAttribute('d'))?.length ?? 0).toBeGreaterThan(200);

        const qrLink = await qr.getAttribute('data-qr-link');
        const url = new URL(qrLink);
        expect(url.searchParams.get('pt')).toBe('128800181');
        expect(url.searchParams.get('ct')).toBe(`${item.expectedCt}_qr`);
        expect(url.searchParams.get('ct').length).toBeLessThanOrEqual(30);
        expect(url.searchParams.get('ppid')).toBe(item.expectedPpid);
        expect(url.searchParams.get('mt')).toBe('8');

        // Shares the adjacent button's store link and product page, with its own _qr campaign token.
        const siblingHref = await qr.evaluate((el) => el.closest('[data-app-cta]')?.querySelector('a.btn-gold')?.getAttribute('href'));
        const siblingUrl = new URL(siblingHref);
        expect(url.origin + url.pathname).toBe(siblingUrl.origin + siblingUrl.pathname);
        expect(url.searchParams.get('pt')).toBe(siblingUrl.searchParams.get('pt'));
        expect(url.searchParams.get('ppid')).toBe(siblingUrl.searchParams.get('ppid'));
        expect(url.searchParams.get('mt')).toBe(siblingUrl.searchParams.get('mt'));
        expect(url.searchParams.get('ct')).toBe(`${siblingUrl.searchParams.get('ct')}_qr`);
      }
      expect(externalImages).toEqual([]);

      await page.setViewportSize({ width: 390, height: 844 });
      for (let i = 0; i < count; i++) {
        await expect(qrs.nth(i)).toBeHidden();
      }
    });
  }
});

test.describe('titles and brand suffix', () => {
  test('the prayers page keeps its winning title and H1, with the plural brand suffix', () => {
    const html = fs.readFileSync(path.join(dist, 'bedtime-prayers-for-adults/index.html'), 'utf8');
    const title = decode(html.match(/<title>([^<]+)<\/title>/i)[1].trim());
    const h1 = decode(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)[1].replace(/<[^>]+>/g, '').trim());
    expect(title).toBe('Bedtime Prayers for Adults — 6 Short Prayers Before Sleep | Bible Bedtimes');
    expect(h1).toBe('Bedtime prayers for adults');
  });

  test('no page title anywhere on the site uses "| Bible Bedtime" without the s', () => {
    const htmlFiles = listHtml(dist);
    expect(htmlFiles.length).toBeGreaterThan(45);
    const bad = [];
    for (const file of htmlFiles) {
      const html = fs.readFileSync(file, 'utf8');
      const title = decode(html.match(/<title>([^<]+)<\/title>/i)?.[1] ?? '');
      if (/\|\s*Bible Bedtime(?!s)\b/.test(title)) {
        bad.push(`${path.relative(dist, file)}: ${title}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
