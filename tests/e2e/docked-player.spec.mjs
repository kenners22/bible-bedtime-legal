// The docked listening bar on the adult prayer guide (DockedSamplePlayer).
// It drives the hero sample's own button and <audio>, appears only after the
// reader pressed play and scrolled the hero away, never starts sound itself,
// and keeps keyboard focus and the reader's place when it goes away.
// Browser checks run on the test build (dist-sample), whose Psalm 23 sample is
// a ten-second quiet stand-in, so the end of a sample is reached quickly.
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const SAMPLE = 'http://127.0.0.1:18766';
const ROUTE = '/bedtime-prayers-for-adults/';
const TITLE = 'Psalm 23 — The Shepherd';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

function listHtml(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? listHtml(p) : p.endsWith('.html') ? [p] : [];
  });
}

async function open(page, { sounds = [] } = {}) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  page.on('request', (r) => { if (/\.(m4a|mp3|aac)(\?|$)/.test(r.url())) sounds.push(r.url()); });
  await page.goto(`${SAMPLE}${ROUTE}`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-guide-hero-action] .sample-play')).toBeVisible();
  return sounds;
}

const dock = (page) => page.locator('[data-dock]');
const audio = (page) => page.locator('[data-guide-hero-action] [data-sample-audio]');
const scrollTo = (page, y) => page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
const scrollY = (page) => page.evaluate(() => Math.round(window.scrollY));
const focused = (page) => page.evaluate(() => {
  const el = document.activeElement;
  const r = el.getBoundingClientRect();
  const header = document.querySelector('header.site-header')?.getBoundingClientRect().bottom ?? 0;
  return {
    tag: el.tagName,
    text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 60),
    onScreen: r.height > 0 && r.bottom > header && r.top < window.innerHeight,
  };
});
// Where the reader is: the viewport top of the first prayer heading on screen.
// (Content above can change height; scroll anchoring keeps this still.)
const place = (page) => page.evaluate(() => {
  const h = [...document.querySelectorAll('main h2')].find((el) => { const r = el.getBoundingClientRect(); return r.top > 0 && r.top < window.innerHeight; });
  return h ? [h.textContent.trim(), Math.round(h.getBoundingClientRect().top)] : null;
});
// The first heading or paragraph below the sticky header (outside the player),
// with its viewport top: what the reader is looking at.
const reading = (page) => page.evaluate(() => {
  const top = document.querySelector('header.site-header')?.getBoundingClientRect().bottom ?? 0;
  const el = [...document.querySelectorAll('main h2, main h3, main p, main li')].find((e) => {
    if (e.closest('[data-sample-wrap]')) return false;
    const r = e.getBoundingClientRect();
    return r.height > 0 && r.top >= top && r.top < window.innerHeight;
  });
  return el ? [el.textContent.trim().slice(0, 40), Math.round(el.getBoundingClientRect().top)] : null;
});
const fast = (page) => audio(page).evaluate((a) => { a.playbackRate = 4; });
// Well past the hero player and the first prayer.
const AWAY = 1500;

async function playThenScrollAway(page) {
  await page.locator('[data-guide-hero-action] .sample-play').click();
  await expect.poll(() => audio(page).evaluate((a) => a.currentTime)).toBeGreaterThan(0);
  await scrollTo(page, AWAY);
  await expect(dock(page)).toBeVisible();
}

test.describe('docked player (static)', () => {
  test('only the adult prayer guide has the bar, once, hidden until used', () => {
    const withDock = [];
    for (const file of listHtml(path.join(root, 'dist'))) {
      const html = fs.readFileSync(file, 'utf8');
      const count = (html.match(/data-dock(?=[\s>])/g) || []).length;
      if (count) withDock.push([path.relative(path.join(root, 'dist'), file), count]);
    }
    expect(withDock).toEqual([[path.join('bedtime-prayers-for-adults', 'index.html'), 1]]);
    const html = fs.readFileSync(path.join(root, 'dist/bedtime-prayers-for-adults/index.html'), 'utf8');
    expect(html).toMatch(/<section class="dock" data-dock hidden data-state="paused" aria-label="Audio player: Psalm 23 — The Shepherd"/);
    // One audio element on the page: the hero sample's.
    expect((html.match(/<audio\b/g) || []).length).toBe(1);
    expect(html).not.toMatch(/<audio[^>]*autoplay/);
  });
});

test.describe('docked player (browser)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('nothing loads or shows before play, even after scrolling', async ({ page }) => {
    const sounds = await open(page);
    await scrollTo(page, AWAY);
    await page.waitForTimeout(400);
    await expect(dock(page)).toBeHidden();
    expect(sounds).toEqual([]);
    expect(await audio(page).evaluate((a) => a.paused)).toBe(true);
  });

  test('after play it follows the reader, drives the same audio, and leaves when the hero is back', async ({ page }) => {
    await open(page);
    await playThenScrollAway(page);
    const play = dock(page).locator('[data-dock-play]');
    await expect(dock(page)).toHaveAttribute('aria-label', `Audio player: ${TITLE}`);
    await expect(play).toHaveAttribute('aria-label', `Pause ${TITLE}`);
    await expect(dock(page).locator('[data-dock-time]')).toHaveText(/^0:\d\d$/);
    await play.click();
    await expect.poll(() => audio(page).evaluate((a) => a.paused)).toBe(true);
    await expect(play).toHaveAttribute('aria-label', `Play ${TITLE}`);
    await expect(page.locator('[data-guide-hero-action] .sample-play')).toHaveAttribute('data-state', 'paused');
    const at = await audio(page).evaluate((a) => a.currentTime);
    await play.click();
    await expect.poll(() => audio(page).evaluate((a) => a.currentTime)).toBeGreaterThan(at);
    await expect(play).toHaveAttribute('aria-label', `Pause ${TITLE}`);
    expect(await page.locator('audio').count()).toBe(1);
    await scrollTo(page, 0);
    await expect(dock(page)).toBeHidden();
    await scrollTo(page, AWAY);
    await expect(dock(page)).toBeVisible();
  });

  test('close pauses, keeps the place in the sample and the page, and puts focus on what is on screen', async ({ page }) => {
    await open(page);
    await playThenScrollAway(page);
    await dock(page).locator('[data-dock-close]').focus();
    const y = await scrollY(page);
    await page.keyboard.press('Enter');
    await expect(dock(page)).toBeHidden();
    expect(await audio(page).evaluate((a) => a.paused)).toBe(true);
    expect(await audio(page).evaluate((a) => a.currentTime)).toBeGreaterThan(0);
    expect(await scrollY(page)).toBe(y);
    const f = await focused(page);
    expect(f.tag).not.toBe('BODY');
    expect(f.onScreen, JSON.stringify(f)).toBe(true);
    // Stays closed while scrolling about, until play is pressed again.
    await scrollTo(page, 0);
    await scrollTo(page, AWAY + 200);
    await page.waitForTimeout(300);
    await expect(dock(page)).toBeHidden();
  });

  test('ending from the bar: Finished, focus on Keep listening, page stays put; Keep listening goes to the end card', async ({ page }) => {
    await open(page);
    await playThenScrollAway(page);
    await fast(page);
    await dock(page).locator('[data-dock-play]').focus();
    const before = await place(page);
    expect(before).not.toBeNull();
    await expect(dock(page)).toHaveAttribute('data-state', 'ended', { timeout: 15_000 });
    await expect(dock(page)).toBeVisible();
    await expect(dock(page).locator('[data-dock-what]')).toHaveText('Finished');
    await expect(dock(page).locator('[data-dock-play]')).toBeHidden();
    await expect(dock(page).locator('[data-dock-more]')).toBeFocused();
    expect(await place(page)).toEqual(before);
    await page.keyboard.press('Enter');
    const ended = page.locator('[data-guide-hero-action] [data-sample-ended]');
    await expect(ended).toBeInViewport();
    await expect(ended.locator('[data-sample-ended-title]')).toBeFocused();
    await expect(dock(page)).toBeHidden();
  });

  test('ending while focus is on the hero button does not move an off-screen reader', async ({ page }) => {
    await open(page);
    const hero = page.locator('[data-guide-hero-action] .sample-play');
    await hero.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => audio(page).evaluate((a) => a.currentTime)).toBeGreaterThan(0);
    await fast(page);
    await scrollTo(page, AWAY);
    await expect(dock(page)).toBeVisible();
    const before = await place(page);
    expect(before).not.toBeNull();
    await expect(dock(page)).toHaveAttribute('data-state', 'ended', { timeout: 15_000 });
    await page.waitForTimeout(300);
    expect(await place(page)).toEqual(before);
    await expect(dock(page)).toBeVisible();
    await expect(dock(page).locator('[data-dock-more]')).toBeVisible();
  });

  // Review case: the sample ends with the reader only just past the hero, so
  // the taller end card used to pull the page back up to the top.
  for (const offset of [20, 100, 800]) {
    test(`ending ${offset}px past the hero (focus on the hero button, reduced motion) leaves the reader where they are`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await open(page);
      const hero = page.locator('[data-guide-hero-action] .sample-play');
      await hero.focus();
      await page.keyboard.press('Enter');
      await expect.poll(() => audio(page).evaluate((a) => a.currentTime)).toBeGreaterThan(0);
      const wrapBottom = await page.locator('[data-guide-hero-action] [data-sample-wrap]').evaluate((w) => w.getBoundingClientRect().bottom + window.scrollY);
      await scrollTo(page, Math.round(wrapBottom + offset));
      await expect(dock(page)).toBeVisible();
      const before = await reading(page);
      expect(before).not.toBeNull();
      await audio(page).evaluate((a) => { a.playbackRate = 8; });
      await expect(dock(page)).toHaveAttribute('data-state', 'ended', { timeout: 15_000 });
      await page.waitForTimeout(500);
      const after = await reading(page);
      expect(after?.[0]).toBe(before[0]);
      expect(Math.abs(after[1] - before[1]), JSON.stringify({ before, after })).toBeLessThanOrEqual(1);
      await expect(dock(page)).toBeVisible();
      await expect(dock(page).locator('[data-dock-more]')).toBeVisible();
      // Focus stays where the reader can see it: the bar's Keep listening.
      const f = await focused(page);
      expect(f.text, JSON.stringify(f)).toBe('Keep listening');
      expect(f.onScreen).toBe(true);
      // Only on request does the page go to the end card.
      await page.keyboard.press('Enter');
      await expect(page.locator('[data-guide-hero-action] [data-sample-ended-title]')).toBeFocused();
      await expect.poll(async () => (await focused(page)).onScreen).toBe(true);
    });
  }

  test('the bar stays until the hero play button itself is clear of the sticky header', async ({ page }) => {
    await open(page);
    await playThenScrollAway(page);
    await dock(page).locator('[data-dock-play]').focus();
    const at = await page.evaluate(() => {
      const b = document.querySelector('[data-guide-hero-action] .sample-play').getBoundingClientRect();
      return { top: b.top + window.scrollY, bottom: b.bottom + window.scrollY, header: document.querySelector('header.site-header').getBoundingClientRect().bottom };
    });
    // Button 2px out from under the header, then half out: not usable, the bar stays.
    for (const shown of [2, Math.round((at.bottom - at.top) / 2)]) {
      await scrollTo(page, Math.round(at.bottom - at.header - shown));
      await page.waitForTimeout(250);
      await expect(dock(page), `${shown}px shown`).toBeVisible();
      await expect(dock(page).locator('[data-dock-play]')).toBeFocused();
    }
    // The whole button below the header: the bar steps aside and focus goes
    // to that button, on screen.
    await scrollTo(page, Math.round(at.top - at.header - 4));
    await expect(dock(page)).toBeHidden();
    await expect(page.locator('[data-guide-hero-action] .sample-play')).toBeFocused();
    expect((await focused(page)).onScreen).toBe(true);
  });

  test('closing the bar at the footer keeps focus and the next Tab there', async ({ page }) => {
    await open(page);
    await playThenScrollAway(page);
    await scrollTo(page, 999_999);
    await page.waitForTimeout(250);
    await expect(dock(page)).toBeVisible();
    const y = await scrollY(page);
    await dock(page).locator('[data-dock-close]').focus();
    await page.keyboard.press('Enter');
    await expect(dock(page)).toBeHidden();
    const f = await focused(page);
    expect(f.onScreen, JSON.stringify(f)).toBe(true);
    expect(f.tag).not.toMatch(/^(BODY|MAIN)$/);
    await page.keyboard.press('Tab');
    await page.waitForTimeout(300);
    const next = await page.evaluate(() => {
      const el = document.activeElement;
      const r = el.getBoundingClientRect();
      return { tag: el.tagName, inFooter: Boolean(el.closest('footer')), top: Math.round(r.top), h: window.innerHeight };
    });
    expect(next.tag, JSON.stringify(next)).toBe('A');
    expect(next.inFooter, JSON.stringify(next)).toBe(true);
    expect(next.top).toBeGreaterThanOrEqual(0);
    expect(next.top).toBeLessThan(next.h);
    expect(Math.abs((await scrollY(page)) - y)).toBeLessThanOrEqual(2);
  });

  test('closing the bar by mouse at the footer also keeps the place', async ({ page }) => {
    await open(page);
    await playThenScrollAway(page);
    await scrollTo(page, 999_999);
    await page.waitForTimeout(250);
    const y = await scrollY(page);
    await dock(page).locator('[data-dock-close]').click();
    await expect(dock(page)).toBeHidden();
    expect((await focused(page)).onScreen).toBe(true);
    expect(Math.abs((await scrollY(page)) - y)).toBeLessThanOrEqual(2);
  });

  test('a dismissed end card retires the bar: no Keep listening for a card that is gone', async ({ page }) => {
    await open(page);
    await page.locator('[data-guide-hero-action] .sample-play').focus();
    await page.keyboard.press('Enter');
    await fast(page);
    await scrollTo(page, AWAY);
    await expect(dock(page)).toHaveAttribute('data-state', 'ended', { timeout: 15_000 });
    await scrollTo(page, 0);
    const ended = page.locator('[data-guide-hero-action] [data-sample-ended]');
    await expect(ended).toBeVisible();
    await ended.locator('[data-sample-dismiss]').click();
    await expect(ended).toBeHidden();
    await expect(page.locator('[data-guide-hero-action] .sample-play')).toBeFocused();
    await scrollTo(page, AWAY);
    await page.waitForTimeout(300);
    await expect(dock(page)).toBeHidden();
    await expect(dock(page).locator('[data-dock-more]')).toBeHidden();
  });

  test('a page shown again from the cache starts with no bar', async ({ page }) => {
    await open(page);
    await playThenScrollAway(page);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await expect(dock(page)).toBeHidden();
    await scrollTo(page, 0);
    await scrollTo(page, AWAY);
    await page.waitForTimeout(300);
    await expect(dock(page)).toBeHidden();
  });

  test('with reduced motion, Keep listening jumps without smooth scrolling', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    await playThenScrollAway(page);
    await fast(page);
    await expect(dock(page)).toHaveAttribute('data-state', 'ended', { timeout: 15_000 });
    const [atClick, later] = await page.evaluate(async () => {
      document.querySelector('[data-dock-more]').click();
      const now = Math.round(window.scrollY);
      await new Promise((r) => setTimeout(r, 600));
      return [now, Math.round(window.scrollY)];
    });
    expect(atClick).toBe(later);
    expect(later).toBeLessThan(AWAY);
    expect(await page.locator('.dock').evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s');
  });

  test('it steps aside for the header menu and stays clear of the sticky store button (iPhone and Android)', async ({ browser }) => {
    for (const userAgent of [IPHONE_UA, ANDROID_UA]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent });
      const page = await ctx.newPage();
      await open(page);
      await playThenScrollAway(page);
      const badge = page.locator('header [data-banner-store]').filter({ visible: true }).first();
      await expect(badge).toBeVisible();
      const b = await badge.boundingBox();
      const d = await dock(page).boundingBox();
      expect(d.y, userAgent).toBeGreaterThan(b.y + b.height);
      expect(d.y + d.height).toBeLessThanOrEqual(844 + 1);
      const toggle = page.locator('header [aria-controls="site-menu"]').first();
      await expect(toggle).toBeVisible();
      await toggle.click();
      await expect(page.locator('#site-menu')).toBeVisible();
      await expect(dock(page)).toBeHidden();
      await page.keyboard.press('Escape');
      await expect(page.locator('#site-menu')).toBeHidden();
      await expect(dock(page)).toBeVisible();
      await ctx.close();
    }
  });

  test('it steps aside for the store picker on other phones', async ({ browser }) => {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      userAgent: 'Mozilla/5.0 (Linux; U; Unknown phone) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36',
    });
    const page = await ctx.newPage();
    await open(page);
    await playThenScrollAway(page);
    const toggle = page.locator('[data-store-picker-toggle]');
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(page.locator('#store-picker')).toBeVisible();
    await expect(dock(page)).toBeHidden();
    await page.locator('#store-picker [data-store-picker-close]').click();
    await expect(page.locator('#store-picker')).toBeHidden();
    await expect(dock(page)).toBeVisible();
    await ctx.close();
  });

  for (const [width, height, scale] of [[320, 640, 1], [320, 640, 2], [390, 844, 1], [390, 844, 1.5], [768, 1024, 1], [1280, 800, 1]]) {
    test(`fits at ${width} px${scale > 1 ? ` with text at ${scale * 100}%` : ''}: no overlaps, 44 px targets, no sideways scroll`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width, height } });
      const page = await ctx.newPage();
      await open(page);
      if (scale > 1) await page.evaluate((s) => { document.documentElement.style.fontSize = `${s * 100}%`; }, scale);
      await playThenScrollAway(page);
      for (const state of ['playing', 'ended']) {
        if (state === 'ended') {
          await fast(page);
          await expect(dock(page)).toHaveAttribute('data-state', 'ended', { timeout: 15_000 });
        }
        const boxes = await dock(page).evaluate((el) => [...el.querySelectorAll('.dock-btn, .dock-title, .dock-what, .dock-time, .dock-more, .dock-x')]
          .filter((c) => getComputedStyle(c).display !== 'none' && c.getBoundingClientRect().width > 0)
          .map((c) => { const r = c.getBoundingClientRect(); return { cls: c.className, x: r.x, y: r.y, w: r.width, h: r.height }; }));
        for (const a of boxes) {
          expect(a.x, `${state} ${a.cls}`).toBeGreaterThanOrEqual(0);
          expect(a.x + a.w, `${state} ${a.cls}`).toBeLessThanOrEqual(width + 0.5);
          if (/dock-(btn|more|x)/.test(a.cls)) expect(Math.min(a.w, a.h), `${state} ${a.cls}`).toBeGreaterThanOrEqual(44);
          for (const b of boxes) {
            if (a === b) continue;
            const overlap = a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
            expect(overlap, `${state} ${a.cls} / ${b.cls}`).toBe(false);
          }
        }
        const d = await dock(page).boundingBox();
        // A third of the screen at most; up to 45% only with text at 200% on a 320 x 640 phone.
        expect(d.height, state).toBeLessThan(height * (scale >= 2 ? 0.45 : 0.34));
        if (width >= 1024) expect(Math.round(d.width)).toBe(420);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      }
      await ctx.close();
    });
  }

  test('keyboard: the bar is reachable by Tab and works with Enter and Space', async ({ page }) => {
    await open(page);
    await playThenScrollAway(page);
    await dock(page).locator('[data-dock-play]').focus();
    await page.keyboard.press('Space');
    await expect.poll(() => audio(page).evaluate((a) => a.paused)).toBe(true);
    await page.keyboard.press('Enter');
    await expect.poll(() => audio(page).evaluate((a) => a.paused)).toBe(false);
    await page.keyboard.press('Tab');
    await expect(dock(page).locator('[data-dock-close]')).toBeFocused();
  });

  test('with the bar showing, the page has no serious or critical axe violations', async ({ page }) => {
    await open(page);
    await playThenScrollAway(page);
    const results = await new AxeBuilder({ page }).include('[data-dock]').analyze();
    const bad = results.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
    expect(bad.map((v) => v.id)).toEqual([]);
  });
});
