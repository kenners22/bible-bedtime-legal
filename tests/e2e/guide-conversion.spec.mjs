// Conversion and first-screen checks across all five landing pages (prayers,
// sleep stories, verses, Psalms and home), the finished end-of-sample card,
// dual-store iOS & Android handling, Psalms playable chips, site-wide 14-day
// free trial wording, build-time desktop QR codes, and title brand suffixes.
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { appleFamilyFor, headerAppleUrlFor, playUrlFor } from './play-links.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'dist');
const SHIPPED = 'http://127.0.0.1:18765';
const SAMPLE = 'http://127.0.0.1:18766';
const TRIAL_TERMS =
  'a 14\u2011day free trial for eligible new subscribers, then £4.99 a month or £34.99 a year unless you cancel.';
const TRIAL_NOTE = `Three stories stay free. Premium has ${TRIAL_TERMS}`;
const PRAYER_NOTE = 'Read tonight’s Scripture and teaching free. Premium adds a bedtime prayer and blessing.';
const CHOOSER_URL = 'https://biblebedtime.uk/download/';

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

// Visible page heights inside phone browser chrome:
// iPhone Safari 390x844 -> 716px of page; Android Chrome 412x915 -> 787px of page.
const IPHONE_FOLD = 716;
const ANDROID_FOLD = 787;
const DESKTOP_FOLD = 800;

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

const landingPages = [
  {
    name: 'prayers',
    route: '/bedtime-prayers-for-adults/',
    isGuide: true,
    storyTitle: 'Psalm 23 — The Shepherd',
    samplePath: '/samples/psalm-23-the-shepherd.m4a',
    free: false,
    totalMinutes: 17,
    ct: 'site_guide_prayers',
    topCt: 'site_guide_prayers_top',
    topQrCt: 'site_guide_prayers_t_qr',
    ppid: '1d9bac35-aca3-441c-9731-674d291d9b08',
    storeScope: '[data-early-cta]',
    trialScope: '[data-early-cta]',
    playerSelector: '[data-guide-hero-action] [data-sample]',
    endedSelector: '[data-guide-hero-action] [data-sample-ended]',
    liveSelector: '[data-guide-hero-action] [data-sample-live]',
    expectedLabel: 'Psalm 23 — The Shepherd · read aloud',
  },
  {
    name: 'sleep-stories',
    route: '/bible-sleep-stories/',
    isGuide: true,
    storyTitle: 'Genesis — Creation and Eden',
    samplePath: '/samples/genesis-creation-and-eden.m4a',
    free: true,
    totalMinutes: 18,
    ct: 'site_guide_sleep_stories',
    topCt: 'site_guide_sleep_stories_top',
    topQrCt: 'site_guide_sleep_stories_t_qr',
    ppid: '1d9bac35-aca3-441c-9731-674d291d9b08',
    storeScope: '[data-early-cta]',
    trialScope: '[data-early-cta]',
    playerSelector: '[data-guide-hero-action] [data-sample]',
    endedSelector: '[data-guide-hero-action] [data-sample-ended]',
    liveSelector: '[data-guide-hero-action] [data-sample-live]',
    expectedLabel: 'Genesis — Creation and Eden · read aloud',
  },
  {
    name: 'verses',
    route: '/bible-verses-for-sleep/',
    isGuide: true,
    storyTitle: 'Psalm 23 — The Shepherd',
    samplePath: '/samples/psalm-23-the-shepherd.m4a',
    free: false,
    totalMinutes: 17,
    ct: 'site_guide_verses_sleep',
    topCt: 'site_guide_verses_sleep_top',
    topQrCt: 'site_guide_verses_sleep_t_qr',
    ppid: 'cd4c6bd7-c68c-4dcf-9ae9-35d0a3556df6',
    storeScope: '[data-early-cta]',
    trialScope: '[data-early-cta]',
    playerSelector: '[data-guide-hero-action] [data-sample]',
    endedSelector: '[data-guide-hero-action] [data-sample-ended]',
    liveSelector: '[data-guide-hero-action] [data-sample-live]',
    expectedLabel: 'Psalm 23 — The Shepherd · read aloud',
    desktopPitch: 'Tonight’s passage and a short teaching are free in the app every night.',
  },
  {
    name: 'psalms',
    route: '/psalms-for-sleep/',
    isGuide: true,
    storyTitle: 'Psalm 23 — The Shepherd',
    samplePath: '/samples/psalm-23-the-shepherd.m4a',
    free: false,
    totalMinutes: 17,
    ct: 'site_guide_psalms_sleep',
    topCt: 'site_guide_psalms_sleep_top',
    topQrCt: 'site_guide_psalms_sleep_t_qr',
    ppid: 'fe89002d-946b-4bc9-b981-d5663935c1bf',
    storeScope: '[data-early-cta]',
    trialScope: '[data-early-cta]',
    playerSelector: '[data-psalm-panel="psalm-23-the-shepherd"] [data-sample]',
    endedSelector: '[data-psalm-panel="psalm-23-the-shepherd"] [data-sample-ended]',
    liveSelector: '[data-psalm-panel="psalm-23-the-shepherd"] [data-sample-live]',
    desktopPitch: 'Psalm 23 and Psalm 91 are read aloud in the app.',
  },
  {
    name: 'home',
    route: '/',
    isGuide: false,
    storyTitle: 'Genesis — Creation and Eden',
    samplePath: '/samples/genesis-creation-and-eden.m4a',
    free: true,
    totalMinutes: 18,
    ct: 'site_home_hero',
    topCt: 'site_home_hero',
    topQrCt: 'site_home_hero_qr',
    ppid: null,
    storeScope: '[data-hero-early-btns]',
    trialScope: '[data-hero-early-foot]',
    playerSelector: '[data-hero-cta] [data-sample]',
    endedSelector: '[data-hero-cta] [data-sample-ended]',
    liveSelector: '[data-hero-cta] [data-sample-live]',
  },
];

test.describe('all five landing pages: first screen on iPhone, Android and desktop', () => {
  for (const item of landingPages) {
    test(`${item.route} keeps player, store button and trial line inside 716px on iPhone 390x844 with no audio fetched before play`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: IPHONE_UA });
      const page = await context.newPage();
      const sounds = await open(page, SHIPPED, item.route);
      await page.waitForTimeout(400);
      expect(sounds).toEqual([]);

      if (item.isGuide) {
        await expect(page.locator('nav[aria-label="Breadcrumb"]')).toBeHidden();
        await expect(page.locator('aside.app-panel a.store-badge--apple')).toHaveCount(1);
      }

      const player = page.locator(item.playerSelector);
      await expect(player).toBeVisible();
      await expect(player).toContainText(item.storyTitle);
      if (item.expectedLabel) await expect(player).toContainText(item.expectedLabel);
      await expect(player.locator('audio')).toHaveAttribute('preload', 'none');
      await expect(player.locator('audio')).not.toHaveAttribute('autoplay', /.*/);

      // Integrated sticky header shows one-tap App Store on iPhone.
      const headerApple = page.locator('header a.head-btn--ios');
      await expect(headerApple).toBeVisible();
      await expect(headerApple).toHaveAccessibleName('Download Bible Bedtimes on the App Store');
      await expect(headerApple.locator('img')).toHaveAttribute('src', '/assets/badges/app-store.svg');
      expect(Math.round((await headerApple.locator('img').boundingBox()).height)).toBe(40);
      // Page-aware header: this page's Apple family and custom product page; the placement stays site_header.
      await expect(headerApple).toHaveAttribute('href', headerAppleUrlFor(item.route));
      await expect(headerApple).toHaveAttribute('data-ct', 'site_header');

      const playerBox = await player.boundingBox();
      expect(playerBox.y + playerBox.height, `${item.route} player bottom <= ${IPHONE_FOLD}`).toBeLessThanOrEqual(IPHONE_FOLD);

      if (item.isGuide) {
        const storeBtn = page.locator(`${item.storeScope} a[data-store="apple"]`);
        const playBtn = page.locator(`${item.storeScope} a[data-store="play"]`);
        const trialNote = page.locator(`${item.trialScope} [data-trial-note]`);
        await expect(storeBtn).toBeVisible();
        await expect(playBtn).toBeVisible();
        await expect(playBtn).toHaveAttribute('href', playUrlFor(item.route, item.topCt));
        await expect(trialNote).toBeVisible();
        await expect(trialNote).toHaveText(TRIAL_NOTE);

        const btnBox = await storeBtn.boundingBox();
        const trialBox = await trialNote.boundingBox();
        expect(btnBox.y + btnBox.height, `${item.route} button bottom <= ${IPHONE_FOLD}`).toBeLessThanOrEqual(IPHONE_FOLD);
        expect(trialBox.y + trialBox.height, `${item.route} trial bottom <= ${IPHONE_FOLD}`).toBeLessThanOrEqual(IPHONE_FOLD);

        const href = new URL(await storeBtn.getAttribute('href'));
        expect(href.searchParams.get('pt')).toBe('128800181');
        expect(href.searchParams.get('ct')).toBe(appleFamilyFor(item.route));
        await expect(storeBtn).toHaveAttribute('data-ct', item.topCt);
        expect(href.searchParams.get('ppid')).toBe(item.ppid);
        expect(href.searchParams.get('mt')).toBe('8');

        // Bottom/inline app panel keeps its own placement (Play utm_content), separate from the first-screen _top
        // placement; on Apple both carry the page's family.
        const panelApple = page.locator('aside.app-panel a[data-store="apple"]');
        const panelHref = new URL(await panelApple.getAttribute('href'));
        expect(panelHref.searchParams.get('ct')).toBe(appleFamilyFor(item.route));
        await expect(panelApple).toHaveAttribute('data-ct', item.ct);
        expect(item.ct).not.toBe(item.topCt);
        expect(panelHref.searchParams.get('ppid')).toBe(item.ppid);
        await expect(page.locator('aside.app-panel a[data-store="play"]')).toHaveAttribute('href', playUrlFor(item.route, item.ct));
      } else {
        // Home avoids duplicate hero store buttons on phones: the header badge is the one-tap
        // store action, the menu has both badges, and the old store row under the player is gone.
        await expect(page.locator(`${item.storeScope} a[data-store="apple"]`)).toBeHidden();
        await expect(page.locator('[data-hero-cta] [data-open-store-picker]')).toHaveCount(0);
        await expect(page.locator(item.trialScope)).toBeHidden();
        const headerBox = await headerApple.boundingBox();
        expect(headerBox.y + headerBox.height, 'home header badge <= fold').toBeLessThanOrEqual(IPHONE_FOLD);
        expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(7600);
        await expect(page.locator('main .final-cta [data-trial-note]')).toHaveText(TRIAL_NOTE);
      }

      // Pressing play fetches the shipped sample and plays; pressing again pauses.
      const playButton = player.locator('button.sample-play');
      await playButton.click();
      await expect(playButton).toHaveAttribute('data-state', 'playing');
      expect(sounds.some((u) => u.endsWith(item.samplePath))).toBe(true);
      await expect.poll(() => player.locator('audio').evaluate((a) => a.currentTime)).toBeGreaterThan(0);

      await playButton.click();
      await expect(playButton).toHaveAttribute('data-state', 'paused');
      await context.close();
    });

    test(`${item.route} shows direct Google Play header CTA and no coming-soon copy on Android 412x915`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 412, height: 915 }, userAgent: ANDROID_UA });
      const page = await context.newPage();
      await open(page, SHIPPED, item.route);

      const player = page.locator(item.playerSelector);
      const headerPlay = page.locator('header a.head-btn--android');
      await expect(player).toBeVisible();
      await expect(headerPlay).toBeVisible();
      await expect(headerPlay).toHaveAccessibleName('Get Bible Bedtimes on Google Play');
      await expect(headerPlay.locator('img')).toHaveAttribute('src', '/assets/badges/google-play.svg');
      expect(Math.round((await headerPlay.locator('img').boundingBox()).height)).toBe(40);
      await expect(headerPlay).toHaveAttribute('href', playUrlFor(item.route, 'site_header'));
      await expect(page.locator('body')).not.toContainText(/coming soon/i);

      const playerBox = await player.boundingBox();
      expect(playerBox.y + playerBox.height, `${item.route} Android player <= ${ANDROID_FOLD}`).toBeLessThanOrEqual(ANDROID_FOLD);

      if (item.isGuide) {
        const iosBtn = page.locator(`${item.storeScope} a[data-store="apple"]`);
        const playBtn = page.locator(`${item.storeScope} a[data-store="play"]`);
        const trialNote = page.locator(`${item.trialScope} [data-trial-note]`);
        await expect(iosBtn).toBeVisible();
        await expect(playBtn).toBeVisible();
        await expect(playBtn).toHaveAttribute('href', playUrlFor(item.route, item.topCt));
        await expect(trialNote).toBeVisible();
        expect((await playBtn.boundingBox()).y + (await playBtn.boundingBox()).height, `${item.route} Android Play btn <= ${ANDROID_FOLD}`).toBeLessThanOrEqual(ANDROID_FOLD);
        expect((await trialNote.boundingBox()).y + (await trialNote.boundingBox()).height, `${item.route} Android trial <= ${ANDROID_FOLD}`).toBeLessThanOrEqual(ANDROID_FOLD);

        const href = new URL(await iosBtn.getAttribute('href'));
        expect(href.searchParams.get('pt')).toBe('128800181');
        expect(href.searchParams.get('ct')).toBe(appleFamilyFor(item.route));
        await expect(iosBtn).toHaveAttribute('data-ct', item.topCt);
        expect(href.searchParams.get('ppid')).toBe(item.ppid);
        expect(href.searchParams.get('mt')).toBe('8');
      } else {
        // The header Google Play badge is the home page's phone store action; the hero store row is gone.
        await expect(page.locator(`${item.trialScope}`)).toBeHidden();
        await expect(page.locator('[data-hero-cta] [data-open-store-picker]')).toHaveCount(0);
        expect((await headerPlay.boundingBox()).y + (await headerPlay.boundingBox()).height).toBeLessThanOrEqual(ANDROID_FOLD);
      }

      // Axe clean on Android view.
      const results = await new AxeBuilder({ page }).analyze();
      const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(blocking).toEqual([]);
      await context.close();
    });

    test(`${item.route} keeps player, both store buttons, trial line and QR above 800px on desktop 1280`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await open(page, SHIPPED, item.route);

      if (item.isGuide) {
        await expect(page.locator('nav[aria-label="Breadcrumb"]')).toBeVisible();
      }
      if (item.desktopPitch) {
        await expect(page.locator(item.storeScope)).toContainText(item.desktopPitch);
      }

      const player = page.locator(item.playerSelector);
      const appleBtn = page.locator(`${item.storeScope} a[data-store="apple"]`);
      const playBtn = page.locator(`${item.storeScope} a[data-store="play"]`);
      const trialNote = page.locator(`${item.trialScope} [data-trial-note]`);
      const qr = page.locator(`${item.trialScope} [data-qr]:not([data-sample-ended] [data-qr])`);

      await expect(player).toBeVisible();
      await expect(appleBtn).toBeVisible();
      await expect(playBtn).toBeVisible();
      await expect(playBtn).toHaveAttribute('href', playUrlFor(item.route, item.topCt));
      await expect(trialNote).toBeVisible();
      await expect(qr).toBeVisible();

      for (const [label, loc] of [
        ['player', player],
        ['App Store button', appleBtn],
        ['Google Play button', playBtn],
        ['trial line', trialNote],
        ['QR', qr],
      ]) {
        const box = await loc.boundingBox();
        expect(box.y + box.height, `${item.route} desktop ${label} <= ${DESKTOP_FOLD}`).toBeLessThanOrEqual(DESKTOP_FOLD);
      }
    });
  }
});

test.describe('finished end-of-sample card on guides and home', () => {
  for (const item of landingPages) {
    test(`${item.route} swaps the player for the finished end card with minutes left, truthful terms, Listen again and tracked _end link`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: IPHONE_UA });
      const page = await context.newPage();
      const sounds = await open(page, SAMPLE, item.route);
      await page.waitForTimeout(300);
      expect(sounds).toEqual([]);

      const player = page.locator(item.playerSelector);
      const playButton = player.locator('button.sample-play');
      const endedCard = page.locator(item.endedSelector);
      await expect(endedCard).toBeHidden();

      // Keyboard play works too.
      await playButton.focus();
      await page.keyboard.press('Enter');
      await expect(playButton).toHaveAttribute('data-state', 'playing');
      await expect(player.locator('.sample-time')).toContainText('Time left:');

      const expectedTitle = `That was two minutes of ${item.storyTitle}.`;
      const expectedBody = item.free
        ? `The whole ${item.totalMinutes} minutes are free in the app. No subscription needed.`
        : `The other ${item.totalMinutes - 2} minutes are in the app with Premium: ${TRIAL_TERMS}`;

      await expect(endedCard).toBeVisible({ timeout: 30_000 });
      // Replaces the resting player card and keeps keyboard focus inside the ended card (never drops to body).
      await expect(player).toBeHidden();
      expect(
        await endedCard.evaluate((el) => el.contains(document.activeElement)),
        `${item.route} keeps focus inside [data-sample-ended]`,
      ).toBe(true);
      await expect(endedCard.locator('[data-sample-ended-title]')).toBeFocused();
      if (item.isGuide) {
        await expect(page.locator('[data-early-cta]')).toBeHidden();
      } else {
        await expect(page.locator('[data-hero-early-btns]')).toBeHidden();
        await expect(page.locator('[data-hero-early-foot]')).toBeHidden();
      }

      await expect(endedCard.locator('[data-sample-ended-title]')).toHaveText(expectedTitle);
      await expect(endedCard.locator('[data-sample-ended-copy]')).toHaveText(expectedBody);
      if (item.free) {
        await expect(endedCard).not.toContainText(/free trial|Premium/i);
        await expect(endedCard.locator('[data-sample-price-note]')).toHaveCount(0);
      } else {
        await expect(endedCard).not.toContainText(/free app|No subscription needed/i);
        await expect(endedCard.locator('[data-sample-price-note]')).toContainText(
          'UK price on both stores. In the US, $4.99/month or $34.99/year is on the App Store only, and Google Play is $5.49/month or $37.99/year.',
        );
      }
      await expect(page.locator(item.liveSelector)).toHaveText(`${expectedTitle} ${expectedBody}`);

      // Fits inside the 716px first screen on iPhone 390x844.
      const endedBox = await endedCard.boundingBox();
      expect(endedBox.y + endedBox.height, `${item.route} end card bottom <= ${IPHONE_FOLD}`).toBeLessThanOrEqual(IPHONE_FOLD);

      // Calm and inline: never a fixed/absolute pop-up covering the text.
      const position = await endedCard.evaluate((el) => getComputedStyle(el).position);
      expect(position).toBe('static');

      const barLink = endedCard.locator('a[data-store="apple"]');
      const playLink = endedCard.locator('a[data-store="play"]');
      await expect(barLink).toBeVisible();
      await expect(playLink).toBeVisible();
      await expect(playLink).toHaveAttribute('href', playUrlFor(item.route, `${item.ct}_end`));
      const href = new URL(await barLink.getAttribute('href'));
      expect(href.searchParams.get('pt')).toBe('128800181');
      expect(href.searchParams.get('ct')).toBe(appleFamilyFor(item.route));
      await expect(barLink).toHaveAttribute('data-ct', `${item.ct}_end`);
      expect(href.searchParams.get('ppid')).toBe(item.ppid);
      expect(href.searchParams.get('mt')).toBe('8');

      // Axe clean while the end card is visible.
      const results = await new AxeBuilder({ page }).analyze();
      const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(blocking).toEqual([]);

      // Listen again has a >=44px target, closes the end card, restores the player and replays.
      const replayBtn = endedCard.locator('[data-sample-replay]');
      await expect(replayBtn).toHaveText('Listen again');
      const replayBox = await replayBtn.boundingBox();
      expect(replayBox.height).toBeGreaterThanOrEqual(44);
      await replayBtn.click();
      await expect(endedCard).toBeHidden();
      await expect(player).toBeVisible();
      await expect(playButton).toHaveAttribute('data-state', 'playing');

      // Pause, wait? No: verify dismiss button works cleanly by triggering ended once more or checking dismiss target on a second load.
      await playButton.click();
      await expect(playButton).toHaveAttribute('data-state', 'paused');
      await context.close();
    });
  }

  test('on desktop 1280, the finished end card keeps the QR code in view with _qr token and ppid, and dismiss restores the player and early CTA', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, SAMPLE, '/bedtime-prayers-for-adults/');

    const player = page.locator('[data-guide-hero-action] [data-sample]');
    const playButton = player.locator('button.sample-play');
    const endedCard = page.locator('[data-guide-hero-action] [data-sample-ended]');
    const earlyCta = page.locator('[data-early-cta]');

    await playButton.click();
    await expect(endedCard).toBeVisible({ timeout: 20_000 });
    await expect(earlyCta).toBeHidden();
    expect(await endedCard.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await expect(endedCard.locator('[data-sample-ended-title]')).toBeFocused();

    const endQr = endedCard.locator('[data-qr]');
    await expect(endQr).toBeVisible();
    expect(await endQr.getAttribute('data-qr-link')).toBe(`${CHOOSER_URL}?ct=site_guide_prayers_t_qr`);
    await expect(endedCard.locator('a[data-store="play"]')).toHaveAttribute('href', playUrlFor('/bedtime-prayers-for-adults/', 'site_guide_prayers_end'));

    const dismissBtn = endedCard.locator('[data-sample-dismiss]');
    const dismissBox = await dismissBtn.boundingBox();
    expect(dismissBox.width).toBeGreaterThanOrEqual(44);
    expect(dismissBox.height).toBeGreaterThanOrEqual(44);
    await dismissBtn.click();
    await expect(endedCard).toBeHidden();
    await expect(player).toBeVisible();
    await expect(earlyCta).toBeVisible();
    await expect(playButton).toBeFocused();
  });
});

test.describe('Psalms guide playable chips', () => {
  test('Psalm 23 and Psalm 91 chips switch and play their two-minute samples while the other five jump to text', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const sounds = await open(page, SHIPPED, '/psalms-for-sleep/');
    await page.waitForTimeout(300);
    expect(sounds).toEqual([]);

    // Five anchor jump links stay as links; Psalm 23 and Psalm 91 are play chip buttons
    // that report state through their Play/Pause label alone (never aria-pressed too).
    const nav = page.locator('nav[aria-label="Psalms on this page and samples"]');
    for (const n of ['4', '121', '131', '139', '62']) {
      await expect(nav.locator(`a[href="#psalm-${n}"]`)).toBeVisible();
    }
    const chip23 = nav.locator('button[data-psalm-chip="psalm-23-the-shepherd"]');
    const chip91 = nav.locator('button[data-psalm-chip="psalm-91-under-the-shadow"]');
    await expect(chip23).toBeVisible();
    await expect(chip91).toBeVisible();
    await expect(chip23).not.toHaveAttribute('aria-pressed');
    await expect(chip91).not.toHaveAttribute('aria-pressed');
    await expect(chip23).toHaveAttribute('data-state', 'paused');
    await expect(chip91).toHaveAttribute('data-state', 'paused');
    await expect(chip23).toHaveAttribute('aria-label', 'Play Psalm 23 — The Shepherd, two-minute sample');
    await expect(chip91).toHaveAttribute('aria-label', 'Play Psalm 91 — Under the Shadow, two-minute sample');

    // Clicking Psalm 23 plays Psalm 23 in the slim player.
    await chip23.click();
    await expect(chip23).not.toHaveAttribute('aria-pressed');
    await expect(chip23).toHaveAttribute('data-state', 'playing');
    await expect(chip23).toHaveAttribute('aria-label', 'Pause Psalm 23 — The Shepherd');
    await expect(page.locator('[data-psalm-panel="psalm-23-the-shepherd"]')).toBeVisible();
    await expect(page.locator('[data-psalm-panel="psalm-91-under-the-shadow"]')).toBeHidden();
    expect(sounds.some((u) => u.endsWith('/samples/psalm-23-the-shepherd.m4a'))).toBe(true);
    await expect.poll(() => page.locator('[data-psalm-panel="psalm-23-the-shepherd"] audio').evaluate((a) => a.currentTime)).toBeGreaterThan(0);

    // Clicking Psalm 91 pauses Psalm 23, switches the slim player to Psalm 91, and plays Psalm 91.
    await chip91.click();
    await expect(chip91).toHaveAttribute('data-state', 'playing');
    await expect(chip91).toHaveAttribute('aria-label', 'Pause Psalm 91 — Under the Shadow');
    await expect(chip23).toHaveAttribute('data-state', 'paused');
    await expect(chip23).toHaveAttribute('aria-label', 'Play Psalm 23 — The Shepherd, two-minute sample');
    await expect(page.locator('[data-psalm-panel="psalm-91-under-the-shadow"]')).toBeVisible();
    await expect(page.locator('[data-psalm-panel="psalm-23-the-shepherd"]')).toBeHidden();
    expect(sounds.some((u) => u.endsWith('/samples/psalm-91-under-the-shadow.m4a'))).toBe(true);
    expect(await page.locator('[data-psalm-panel="psalm-23-the-shepherd"] audio').evaluate((a) => a.paused)).toBe(true);
    await expect.poll(() => page.locator('[data-psalm-panel="psalm-91-under-the-shadow"] audio').evaluate((a) => a.currentTime)).toBeGreaterThan(0);

    // Clicking Psalm 91 again pauses it.
    await chip91.click();
    await expect(chip91).toHaveAttribute('data-state', 'paused');
    await expect(chip91).toHaveAttribute('aria-label', 'Play Psalm 91 — Under the Shadow, two-minute sample');
    expect(await page.locator('[data-psalm-panel="psalm-91-under-the-shadow"] audio').evaluate((a) => a.paused)).toBe(true);
  });

  test('Psalm 91 finishes into its own 14-minutes-left end card, and tapping Psalm 23 switches cleanly back to playing', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, SAMPLE, '/psalms-for-sleep/');

    const chip23 = page.locator('button[data-psalm-chip="psalm-23-the-shepherd"]');
    const chip91 = page.locator('button[data-psalm-chip="psalm-91-under-the-shadow"]');
    const ended91 = page.locator('[data-psalm-panel="psalm-91-under-the-shadow"] [data-sample-ended]');

    await chip91.click();
    await expect(ended91).toBeVisible({ timeout: 20_000 });
    await expect(chip91).toBeFocused();
    await expect(ended91).toContainText('That was two minutes of Psalm 91 — Under the Shadow.');
    await expect(ended91).toContainText(`The other 14 minutes are in the app with Premium: ${TRIAL_TERMS}`);
    await expect(page.locator('[data-early-cta]')).toBeHidden();

    const href = new URL(await ended91.locator('a.store-badge--apple').getAttribute('href'));
    expect(href.searchParams.get('ct')).toBe('site_psalms_verses');
    await expect(ended91.locator('a.store-badge--apple')).toHaveAttribute('data-ct', 'site_guide_psalms_sleep_end');
    expect(href.searchParams.get('ppid')).toBe('fe89002d-946b-4bc9-b981-d5663935c1bf');

    // Tapping Psalm 23 closes the Psalm 91 end card, restores the early CTA and plays Psalm 23.
    await chip23.click();
    await expect(ended91).toBeHidden();
    await expect(page.locator('[data-psalm-panel="psalm-23-the-shepherd"]')).toBeVisible();
    await expect(chip23).toHaveAttribute('data-state', 'playing');
    await expect(chip23).toHaveAttribute('aria-label', 'Pause Psalm 23 — The Shepherd');
    await expect(page.locator('[data-early-cta]')).toBeVisible();
    await chip23.click();
    await expect(chip23).toHaveAttribute('data-state', 'paused');
    await expect(chip23).toHaveAttribute('aria-label', 'Play Psalm 23 — The Shepherd, two-minute sample');
  });

  test('without JavaScript, Psalm 23 and Psalm 91 chips fall back to anchor jump links with no player shown', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await open(page, SHIPPED, '/psalms-for-sleep/');

    const nav = page.locator('nav[aria-label="Psalms on this page and samples"]');
    for (const n of ['4', '23', '91', '121', '131', '139', '62']) {
      await expect(nav.locator(`a[href="#psalm-${n}"]`)).toBeVisible();
    }
    await expect(nav.locator('button[data-psalm-chip]')).toHaveCount(2);
    await expect(nav.locator('button[data-psalm-chip]').first()).toBeHidden();
    await expect(page.locator('[data-sample]').first()).toBeHidden();
    await context.close();
  });
});

test.describe('Adult prayer guide', () => {
  const route = '/bedtime-prayers-for-adults/';
  const placement = 'site_guide_prayers_after1';
  const apple = 'https://apps.apple.com/app/apple-store/id6773492861?pt=128800181&ct=site_prayers&ppid=1d9bac35-aca3-441c-9731-674d291d9b08&mt=8';
  const play = playUrlFor(route, placement);

  test('six linked prayers retain their gold phrases and one invitation follows the first Amen', async ({ page }) => {
    await open(page, SHIPPED, route);
    const ids = ['peace', 'anxiety', 'protection', 'thanks', 'awake', 'loved-ones'];
    const links = page.getByRole('navigation', { name: 'Prayers on this page' }).locator('a');
    expect(await links.evaluateAll((items) => items.map((a) => a.hash))).toEqual(ids.map((id) => '#' + id));
    const prayers = page.locator('.prayer');
    expect(await prayers.evaluateAll((items) => items.map((p) => p.id))).toEqual(ids);
    await expect(prayers.locator('h2')).toHaveText(await links.allTextContents());
    await expect(prayers.locator('p:last-child')).toHaveText(ids.map(() => /Amen\.$/));
    expect(await prayers.evaluateAll((items) => items.map((p) =>
      [...p.querySelectorAll('.gold-word')].map((span) => span.textContent)
    ))).toEqual([
      ['Quiet', 'peace', 'safe'], ['care for me', 'your peace'], ['Watch over', 'your wings', 'refreshed'],
      ['gifts', 'rest', 'mercies'], ['remember', 'Be near', 'trust'], ['rest', 'heal', 'hold them'],
    ]);
    await expect(page.locator('.invitation')).toHaveCount(1);
    await expect(page.locator('#peace + aside.invitation + #anxiety')).toHaveCount(1);
    const invitation = page.getByRole('complementary', { name: 'End the day in prayer' });
    await expect(invitation.locator('.scripture-card__ref')).toHaveText('Bible Bedtimes app');
    await expect(invitation.locator('p')).toHaveText(PRAYER_NOTE);
    await expect(page.locator(`[data-ct="${placement}"]`)).toHaveCount(2);
  });

  for (const [name, width, ua, stores, js = true] of [
    ['iPhone', 320, IPHONE_UA, ['apple']],
    ['Android', 360, ANDROID_UA, ['play']],
    ['unknown mobile', 390, undefined, ['apple', 'play']],
    ['desktop', 1366, undefined, ['apple', 'play']],
    ['wide iPad', 1024, IPHONE_UA, ['apple', 'play']],
    ['no JS', 320, ANDROID_UA, ['apple', 'play'], false],
  ]) {
    test(`${name} shows the right direct stores and retains both routes`, async ({ browser }) => {
      const page = await browser.newPage({ viewport: { width, height: 844 }, userAgent: ua, javaScriptEnabled: js });
      try {
        await open(page, SHIPPED, route + '?ct=ignored&utm_campaign=ignored');
        const invitation = page.locator('.invitation');
        const visible = invitation.locator('a:visible');
        await expect(visible).toHaveCount(stores.length);
        await expect(invitation.locator('[data-store="apple"]')).toHaveAttribute('href', apple);
        await expect(invitation.locator('[data-store="play"]')).toHaveAttribute('href', play);
        for (const store of stores) {
          const link = invitation.locator(`[data-store="${store}"]`);
          await expect(link).toBeVisible();
          await expect(link).toHaveAccessibleName(store === 'apple' ? 'App Store' : 'Google Play');
          expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
        }
        if (stores.length === 1) {
          await page.getByRole('button', { name: 'Menu', exact: true }).press('Enter');
          await expect(page.locator('#menu-apple')).toBeVisible();
          await expect(page.locator('#menu-play')).toBeVisible();
          await expect(page.locator('#menu-play')).toHaveAttribute('href', playUrlFor(route, 'site_header'));
          await page.keyboard.press('Escape');
          await expect(page.locator('#site-menu')).toBeHidden();
        }
        await expect(invitation.locator('p')).toHaveCSS('font-size', '16px');
        await expect(page.locator('#peace .scripture-card__quote')).toHaveCSS('font-size', width >= 640 ? '25px' : '22px');
      } finally {
        await page.close();
      }
    });
  }

  test('200% type, user spacing and forced colours keep the cards readable at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page, SHIPPED, route);
    await page.addStyleTag({ content: `
      html { font-size: 200% !important; }
      * { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; }
      p { margin-bottom: 2em !important; }
    ` });
    await expect(page.locator('#peace .scripture-card__quote')).toHaveCSS('font-size', '44px');
    await expect(page.locator('.invitation-copy')).toHaveCSS('font-size', '32px');
    const overflow = await page.locator('.prayers, .prayers *').evaluateAll((items) =>
      items.filter((el) => el.clientWidth && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1))
        .map((el) => el.outerHTML.slice(0, 80)));
    expect(overflow).toEqual([]);
    await page.emulateMedia({ forcedColors: 'active' });
    const text = page.locator('.prayers h2, .prayers h3, .prayers p, .gold-word, .invitation a');
    expect(await text.evaluateAll((items) => items.every((el) => {
      const css = getComputedStyle(el);
      return css.color !== 'rgba(0, 0, 0, 0)' && css.backgroundImage === 'none';
    }))).toBe(true);
  });
});

test.describe('free and Premium wording beside store buttons', () => {
  test('English pages keep trial terms and prices, with a short free/Premium note for the prayer invitation', async ({ page }) => {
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

    // Rendered DOM structural check on every primary template route: every resting main App Store button
    // (outside [data-sample-ended], which carries its own free/Premium minutes-left copy) lives inside a
    // [data-app-cta] block. Only the invitation after the first prayer describes free/Premium instead of a trial.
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
      const check = await page.evaluate(({ trial, prayer }) => {
        const buttons = [...document.querySelectorAll('main a[data-store="apple"], main a[data-store="play"]')]
          .filter((a) => !a.closest('[data-sample-ended]'));
        return buttons.map((btn) => {
          const box = btn.closest('[data-app-cta]');
          const invitation = location.pathname === '/bedtime-prayers-for-adults/'
            && box?.matches('#peace + aside.invitation') && btn.dataset.ct === 'site_guide_prayers_after1';
          const note = box?.querySelector(invitation ? '.invitation-copy' : '[data-trial-note]')?.textContent?.trim();
          return { href: btn.getAttribute('href'), hasBox: Boolean(box), matches: note === (invitation ? prayer : trial) };
        });
      }, { trial: TRIAL_NOTE, prayer: PRAYER_NOTE });
      expect(check.length, `${route} expected at least two resting main store links`).toBeGreaterThanOrEqual(2);
      for (const item of check) {
        expect(item.hasBox, `${route} ${item.href} missing data-app-cta`).toBe(true);
        expect(item.matches, `${route} ${item.href} missing matching free/Premium wording`).toBe(true);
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

      const qrs = page.locator('[data-qr]:not([data-sample-ended] [data-qr])');
      const count = await qrs.count();
      expect(count, item.route).toBeGreaterThan(0);

      const qrCts = [];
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
        const isEarly = await qr.evaluate((el) => Boolean(el.closest('[data-early-cta]')));
        const expectedQrCt = isEarly ? `${item.expectedCt}_t_qr` : `${item.expectedCt}_qr`;
        expect(expectedQrCt.length).toBeLessThanOrEqual(30);
        expect(qrLink).toBe(`${CHOOSER_URL}?ct=${expectedQrCt}`);
        qrCts.push(expectedQrCt);

        // Adjacent App Store button preserves its placement token and ppid.
        const siblingHref = await qr.evaluate((el) => el.closest('[data-app-cta]')?.querySelector('a[data-store="apple"]')?.getAttribute('href'));
        const siblingUrl = new URL(siblingHref);
        expect(siblingUrl.searchParams.get('pt')).toBe('128800181');
        expect(siblingUrl.searchParams.get('ppid')).toBe(item.expectedPpid);
        expect(siblingUrl.searchParams.get('mt')).toBe('8');
        const expectedSiblingCt = isEarly ? `${item.expectedCt}_top` : item.expectedCt;
        expect(siblingUrl.searchParams.get('ct')).toBe(appleFamilyFor(item.route));
        expect(await qr.evaluate((el) => el.closest('[data-app-cta]')?.querySelector('a[data-store="apple"]')?.getAttribute('data-ct'))).toBe(expectedSiblingCt);
      }
      // Every resting QR on the page carries a distinct campaign token.
      expect(new Set(qrCts).size, `${item.route} QR tokens ${qrCts}`).toBe(qrCts.length);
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
