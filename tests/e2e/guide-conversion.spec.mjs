// Conversion and first-screen checks across all five landing pages (prayers,
// sleep stories, verses, Psalms and home), the finished end-of-sample card,
// pre-launch Android handling, Psalms playable chips, site-wide 14-day free
// trial wording, build-time desktop QR codes, and title brand suffixes.
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'dist');
const SHIPPED = 'http://127.0.0.1:18765';
const SAMPLE = 'http://127.0.0.1:18766';
const TRIAL_TERMS =
  'a 14\u2011day free trial for eligible new subscribers, then £4.99 a month or £34.99 a year unless you cancel.';
const TRIAL_NOTE = `Three stories stay free. Premium has ${TRIAL_TERMS}`;
const ANDROID_SOON = 'On Android? Bible Bedtimes is coming soon to Google Play.';
const ANDROID_IOS_LINK = 'Available now on iPhone and iPad';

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
        await expect(page.locator('aside.app-panel a.btn-gold')).toHaveCount(1);
      }

      const player = page.locator(item.playerSelector);
      await expect(player).toBeVisible();
      await expect(player).toContainText(item.storyTitle);
      if (item.expectedLabel) await expect(player).toContainText(item.expectedLabel);
      await expect(player.locator('audio')).toHaveAttribute('preload', 'none');
      await expect(player.locator('audio')).not.toHaveAttribute('autoplay', /.*/);

      const storeBtn = page.locator(`${item.storeScope} a.btn-gold.store-ios-btn`);
      const trialNote = page.locator(`${item.trialScope} [data-trial-note]`);
      await expect(storeBtn).toBeVisible();
      await expect(trialNote).toBeVisible();
      await expect(trialNote).toHaveText(TRIAL_NOTE);

      // Quiet Android notice is hidden on iPhone.
      await expect(page.locator(`${item.storeScope} [data-android-soon]`)).toBeHidden();
      await expect(page.locator(`${item.storeScope} [data-android-ios-link]`)).toBeHidden();

      const playerBox = await player.boundingBox();
      const btnBox = await storeBtn.boundingBox();
      const trialBox = await trialNote.boundingBox();
      expect(playerBox.y + playerBox.height, `${item.route} player bottom <= ${IPHONE_FOLD}`).toBeLessThanOrEqual(IPHONE_FOLD);
      expect(btnBox.y + btnBox.height, `${item.route} button bottom <= ${IPHONE_FOLD}`).toBeLessThanOrEqual(IPHONE_FOLD);
      expect(trialBox.y + trialBox.height, `${item.route} trial bottom <= ${IPHONE_FOLD}`).toBeLessThanOrEqual(IPHONE_FOLD);

      const href = new URL(await storeBtn.getAttribute('href'));
      expect(href.searchParams.get('pt')).toBe('128800181');
      expect(href.searchParams.get('ct')).toBe(item.topCt);
      expect(href.searchParams.get('ct').length).toBeLessThanOrEqual(30);
      expect(href.searchParams.get('ppid')).toBe(item.ppid);
      expect(href.searchParams.get('mt')).toBe('8');

      if (item.isGuide) {
        // Bottom/inline app panel keeps the historical campaign token, separate from the first-screen _top token.
        const panelHref = new URL(await page.locator('aside.app-panel a.btn-gold').getAttribute('href'));
        expect(panelHref.searchParams.get('ct')).toBe(item.ct);
        expect(panelHref.searchParams.get('ct')).not.toBe(item.topCt);
        expect(panelHref.searchParams.get('ppid')).toBe(item.ppid);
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

    test(`${item.route} shows the quiet coming-soon Android line (no Play badge) above the fold on Android 412x915`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 412, height: 915 }, userAgent: ANDROID_UA });
      const page = await context.newPage();
      await open(page, SHIPPED, item.route);

      const player = page.locator(item.playerSelector);
      const androidSoon = page.locator(`${item.storeScope} [data-android-soon]`);
      const iosLink = page.locator(`${item.storeScope} [data-android-ios-link]`);
      const iosBtn = page.locator(`${item.storeScope} a.btn-gold.store-ios-btn`);
      const trialNote = page.locator(`${item.trialScope} [data-trial-note]`);

      await expect(player).toBeVisible();
      await expect(androidSoon).toBeVisible();
      await expect(androidSoon).toHaveText(ANDROID_SOON);
      await expect(iosLink).toBeVisible();
      await expect(iosLink).toHaveText(ANDROID_IOS_LINK);
      await expect(iosBtn).toBeHidden();
      await expect(trialNote).toBeVisible();

      // No Google Play button, badge, or Play Store link anywhere on the page.
      await expect(page.locator('a[href*="play.google.com"]')).toHaveCount(0);
      await expect(page.locator('main')).not.toContainText(/Get it on Google Play/i);

      const playerBox = await player.boundingBox();
      const soonBox = await androidSoon.boundingBox();
      const iosLinkBox = await iosLink.boundingBox();
      const trialBox = await trialNote.boundingBox();
      expect(iosLinkBox.height, `${item.route} Android iPhone/iPad link >= 44px`).toBeGreaterThanOrEqual(44);
      expect(playerBox.y + playerBox.height, `${item.route} Android player <= ${ANDROID_FOLD}`).toBeLessThanOrEqual(ANDROID_FOLD);
      expect(soonBox.y + soonBox.height, `${item.route} Android notice <= ${ANDROID_FOLD}`).toBeLessThanOrEqual(ANDROID_FOLD);
      expect(iosLinkBox.y + iosLinkBox.height, `${item.route} Android iPhone link <= ${ANDROID_FOLD}`).toBeLessThanOrEqual(ANDROID_FOLD);
      expect(trialBox.y + trialBox.height, `${item.route} Android trial <= ${ANDROID_FOLD}`).toBeLessThanOrEqual(ANDROID_FOLD);

      const href = new URL(await iosLink.getAttribute('href'));
      expect(href.searchParams.get('pt')).toBe('128800181');
      expect(href.searchParams.get('ct')).toBe(item.topCt);
      expect(href.searchParams.get('ct').length).toBeLessThanOrEqual(30);
      expect(href.searchParams.get('ppid')).toBe(item.ppid);
      expect(href.searchParams.get('mt')).toBe('8');

      // Axe clean on Android view.
      const results = await new AxeBuilder({ page }).analyze();
      const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(blocking).toEqual([]);
      await context.close();
    });

    test(`${item.route} keeps player, store button, Android line, trial line and QR above 800px on desktop 1280`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await open(page, SHIPPED, item.route);

      if (item.isGuide) {
        await expect(page.locator('nav[aria-label="Breadcrumb"]')).toBeVisible();
      }
      if (item.desktopPitch) {
        await expect(page.locator(item.storeScope)).toContainText(item.desktopPitch);
      }

      const player = page.locator(item.playerSelector);
      const storeBtn = page.locator(`${item.storeScope} a.btn-gold.store-ios-btn`);
      const androidSoon = page.locator(`${item.storeScope} [data-android-soon]`);
      const trialNote = page.locator(`${item.trialScope} [data-trial-note]`);
      const qr = page.locator(`${item.trialScope} [data-qr]:not([data-sample-ended] [data-qr])`);

      await expect(player).toBeVisible();
      await expect(storeBtn).toBeVisible();
      await expect(androidSoon).toBeVisible();
      await expect(androidSoon).toHaveText(ANDROID_SOON);
      await expect(trialNote).toBeVisible();
      await expect(qr).toBeVisible();

      for (const [label, loc] of [
        ['player', player],
        ['store button', storeBtn],
        ['Android line', androidSoon],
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
      } else {
        await expect(endedCard).not.toContainText(/free app|No subscription needed/i);
      }
      await expect(page.locator(item.liveSelector)).toHaveText(`${expectedTitle} ${expectedBody}`);

      // Fits inside the 716px first screen on iPhone 390x844.
      const endedBox = await endedCard.boundingBox();
      expect(endedBox.y + endedBox.height, `${item.route} end card bottom <= ${IPHONE_FOLD}`).toBeLessThanOrEqual(IPHONE_FOLD);

      // Calm and inline: never a fixed/absolute pop-up covering the text.
      const position = await endedCard.evaluate((el) => getComputedStyle(el).position);
      expect(position).toBe('static');

      const barLink = endedCard.locator('a.btn-gold');
      await expect(barLink).toHaveText('Download on the App Store');
      const href = new URL(await barLink.getAttribute('href'));
      expect(href.searchParams.get('pt')).toBe('128800181');
      expect(href.searchParams.get('ct')).toBe(`${item.ct}_end`);
      expect(href.searchParams.get('ct').length).toBeLessThanOrEqual(30);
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
    const qrUrl = new URL(await endQr.getAttribute('data-qr-link'));
    expect(qrUrl.searchParams.get('ct')).toBe('site_guide_prayers_t_qr');
    expect(qrUrl.searchParams.get('ct').length).toBeLessThanOrEqual(30);
    expect(qrUrl.searchParams.get('ppid')).toBe('1d9bac35-aca3-441c-9731-674d291d9b08');
    await expect(endedCard.locator('[data-android-soon]')).toBeVisible();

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

    const href = new URL(await ended91.locator('a.btn-gold').getAttribute('href'));
    expect(href.searchParams.get('ct')).toBe('site_guide_psalms_sleep_end');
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

test.describe('honest 14-day free trial line beside every App Store button', () => {
  test('every built English page puts the shared 14-day trial line with the post-trial price next to every resting in-page App Store button', async ({ page }) => {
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
    // [data-app-cta] block containing a [data-trial-note] with the exact shared wording.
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
          .filter((a) => !a.closest('[data-sample-ended]'))
          .filter((a) => (a.getAttribute('href') || '').startsWith('https://apps.apple.com/app/apple-store/id6773492861'));
        return buttons.map((btn) => {
          const box = btn.closest('[data-app-cta]');
          const note = box?.querySelector('[data-trial-note]')?.textContent?.trim() ?? '';
          return { href: btn.getAttribute('href'), hasBox: Boolean(box), matches: note === expected };
        });
      }, TRIAL_NOTE);
      expect(check.length, `${route} expected at least one resting main App Store button`).toBeGreaterThan(0);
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
        const url = new URL(qrLink);
        const isEarly = await qr.evaluate((el) => Boolean(el.closest('[data-early-cta]')));
        const expectedQrCt = isEarly ? `${item.expectedCt}_t_qr` : `${item.expectedCt}_qr`;
        expect(url.searchParams.get('pt')).toBe('128800181');
        expect(url.searchParams.get('ct')).toBe(expectedQrCt);
        expect(url.searchParams.get('ct').length).toBeLessThanOrEqual(30);
        expect(url.searchParams.get('ppid')).toBe(item.expectedPpid);
        expect(url.searchParams.get('mt')).toBe('8');
        qrCts.push(url.searchParams.get('ct'));

        // Shares the adjacent button's store link and product page, with its own QR campaign token.
        const siblingHref = await qr.evaluate((el) => el.closest('[data-app-cta]')?.querySelector('a.btn-gold')?.getAttribute('href'));
        const siblingUrl = new URL(siblingHref);
        expect(url.origin + url.pathname).toBe(siblingUrl.origin + siblingUrl.pathname);
        expect(url.searchParams.get('pt')).toBe(siblingUrl.searchParams.get('pt'));
        expect(url.searchParams.get('ppid')).toBe(siblingUrl.searchParams.get('ppid'));
        expect(url.searchParams.get('mt')).toBe(siblingUrl.searchParams.get('mt'));
        const expectedSiblingCt = isEarly ? `${item.expectedCt}_top` : item.expectedCt;
        expect(siblingUrl.searchParams.get('ct')).toBe(expectedSiblingCt);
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
