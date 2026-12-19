// The two-minute sample player on story pages.
// The shipped list (src/data/samples.json) covers all 34 stories, with their
// audio files under public/samples/. A test-only build (dist-sample, made by
// `npm run build:sample`) also lists a ten-second quiet stand-in for one story,
// a missing file for another and no entry for the rest, so end-of-sample reset,
// failed loads and the absent-player path are tested too.
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { playUrl } from './play-links.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'dist');
const distSample = path.join(root, 'dist-sample');
const SHIPPED = 'http://127.0.0.1:18765';
const SAMPLE = 'http://127.0.0.1:18766';
const WITH = '/stories/genesis-creation-and-eden/';
const MISSING = '/stories/noah-ark-and-rain/';
const WITHOUT = '/stories/david-and-goliath/';
const TITLE = 'Genesis — Creation and Eden';
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'src/data/catalog-snapshot.json'), 'utf8'));

// The sound is really paused: well short of its end, and not moving.
async function expectHeld(page) {
  const audio = page.locator('[data-sample] audio');
  await expect.poll(() => audio.evaluate((a) => a.currentTime)).toBeGreaterThan(0);
  const at = await audio.evaluate((a) => a.currentTime);
  expect(at).toBeLessThan(8);
  await page.waitForTimeout(600);
  expect(await audio.evaluate((a) => ({ paused: a.paused, ended: a.ended, at: a.currentTime }))).toEqual({ paused: true, ended: false, at });
}

function listHtml(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? listHtml(p) : p.endsWith('.html') ? [p] : [];
  });
}

async function open(page, route, sounds = []) {
  await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await page.route('https://fonts.gstatic.com/**', (r) => r.abort());
  await page.route('https://static.cloudflareinsights.com/**', (r) => r.abort());
  page.on('request', (r) => { if (/\.(m4a|mp3|aac)(\?|$)/.test(r.url())) sounds.push(r.url()); });
  await page.goto(`${SAMPLE}${route}`, { waitUntil: 'domcontentloaded' });
  return sounds;
}

test.describe('the shipped site', () => {
  test('every story page and the five main landing pages ship with two-minute sample players, and no other page does', () => {
    const list = JSON.parse(fs.readFileSync(path.join(root, 'src/data/samples.json'), 'utf8'));
    const byId = new Map(list.map((entry) => [entry.id, entry]));
    expect(list).toHaveLength(catalog.stories.length);
    expect(byId.size).toBe(catalog.stories.length);

    const pageSamples = new Map([
      ['index.html', ['genesis-creation-and-eden']],
      [path.join('bedtime-prayers-for-adults', 'index.html'), ['psalm-23-the-shepherd']],
      [path.join('bible-sleep-stories', 'index.html'), ['genesis-creation-and-eden']],
      [path.join('bible-verses-for-sleep', 'index.html'), ['psalm-23-the-shepherd']],
      [path.join('psalms-for-sleep', 'index.html'), ['psalm-23-the-shepherd', 'psalm-91-under-the-shadow']],
    ]);
    const pagesWithSamples = new Set([
      ...catalog.stories.map((st) => path.join('stories', st.id, 'index.html')),
      ...pageSamples.keys(),
    ]);
    for (const story of catalog.stories) {
      const entry = byId.get(story.id);
      expect(entry, story.id).toEqual({
        id: story.id,
        src: `/samples/${story.id}.m4a`,
        seconds: 120,
      });
      const audioPath = path.join(dist, 'samples', `${story.id}.m4a`);
      expect(fs.existsSync(audioPath), audioPath).toBe(true);
      expect(fs.statSync(audioPath).size, story.id).toBeGreaterThan(100_000);

      const rel = path.join('stories', story.id, 'index.html');
      const html = fs.readFileSync(path.join(dist, rel), 'utf8');
      const mins = Math.round(story.durationSeconds / 60);
      expect(html, rel).toContain('data-sample');
      expect(html, rel).toContain('<audio');
      expect(html, rel).toContain('Hear the first two minutes');
      expect(html, rel).toContain(`src="/samples/${story.id}.m4a"`);
      expect(html, rel).toContain(`That was two minutes of ${story.title}.`);
      expect(html, rel).toContain('Listen again');
      if (story.access === 'free') {
        expect(html, rel).toContain(`The whole ${mins} minutes are free in the app. No subscription needed.`);
        expect(html, rel).not.toContain('in the app with Premium:');
      } else {
        expect(html, rel).toContain(`The other ${mins - 2} minutes are in the app with Premium: a 14\u2011day free trial for eligible new subscribers, then £4.99 a month or £34.99 a year unless you cancel.`);
        expect(html, rel).not.toContain('No subscription needed.');
        expect(html, rel).not.toContain('Keep listening in the free app');
      }
    }

    for (const [rel, storyIds] of pageSamples) {
      const html = fs.readFileSync(path.join(dist, rel), 'utf8');
      expect(html, rel).toContain('data-sample');
      expect(html, rel).toContain('<audio');
      for (const storyId of storyIds) {
        expect(html, rel).toContain(`src="/samples/${storyId}.m4a"`);
      }
    }

    const pages = listHtml(dist);
    expect(pages.length).toBeGreaterThan(40);
    for (const file of pages) {
      const rel = path.relative(dist, file);
      if (pagesWithSamples.has(rel)) continue;
      const html = fs.readFileSync(file, 'utf8');
      expect(html, rel).not.toContain('data-sample');
      expect(html, rel).not.toContain('<audio');
      expect(html, rel).not.toContain('Hear the first two minutes');
    }
    expect(fs.existsSync(path.join(dist, 'test-sample.m4a'))).toBe(false);
  });

  test('every listed sample is a known story and two minutes long', () => {
    const list = JSON.parse(fs.readFileSync(path.join(root, 'src/data/samples.json'), 'utf8'));
    const ids = new Set(catalog.stories.map((st) => st.id));
    expect(Array.isArray(list)).toBe(true);
    for (const entry of list) {
      expect(ids.has(entry.id), entry.id).toBe(true);
      expect(typeof entry.src, entry.id).toBe('string');
      if (entry.src.startsWith('/')) {
        expect(fs.existsSync(path.join(dist, entry.src.slice(1))), entry.src).toBe(true);
      }
      // The resting time comes from the list and the count from the file: keep them the same.
      expect(entry.seconds, entry.id).toBe(120);
    }
  });

  test('a sample adds nothing to the title, description, headings or structured data', () => {
    const pick = (html) => ({
      title: html.match(/<title>.*?<\/title>/s)[0],
      description: html.match(/<meta name="description"[^>]*>/)[0],
      headings: html.match(/<h[1-6][^>]*>.*?<\/h[1-6]>/gs),
      data: html.match(/<script type="application\/ld\+json">.*?<\/script>/gs),
      banner: html.match(/<meta name="apple-itunes-app"[^>]*>/)[0],
    });
    const rel = path.join('stories', 'david-and-goliath', 'index.html');
    const withSample = fs.readFileSync(path.join(dist, rel), 'utf8');
    const plain = fs.readFileSync(path.join(distSample, rel), 'utf8');
    expect(withSample).toContain('data-sample');
    expect(plain).not.toContain('data-sample');
    expect(pick(withSample)).toEqual(pick(plain));
  });

  test('a shipped story page loads its real sample only on play, plays and pauses', async ({ page }) => {
    const sounds = [];
    const statuses = [];
    await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
    await page.route('https://fonts.gstatic.com/**', (r) => r.abort());
    await page.route('https://static.cloudflareinsights.com/**', (r) => r.abort());
    page.on('request', (r) => { if (/\.(m4a|mp3|aac)(\?|$)/.test(r.url())) sounds.push(r.url()); });
    page.on('response', (r) => { if (/\.(m4a|mp3|aac)(\?|$)/.test(r.url())) statuses.push(r.status()); });

    await page.goto(`${SHIPPED}${WITH}`, { waitUntil: 'load' });
    await page.waitForTimeout(500);
    expect(sounds).toEqual([]);

    const button = page.locator('[data-sample] button');
    await expect(button).toBeVisible();
    await button.click();
    await expect(button).toHaveAttribute('data-state', 'playing');
    expect(sounds.some((u) => u.endsWith('/samples/genesis-creation-and-eden.m4a'))).toBe(true);
    await expect.poll(() => statuses.some((s) => s === 200 || s === 206)).toBe(true);
    await expect.poll(() => page.locator('[data-sample] audio').evaluate((a) => a.currentTime)).toBeGreaterThan(0);
    const duration = await page.locator('[data-sample] audio').evaluate((a) => a.duration);
    expect(Math.round(duration)).toBe(120);

    await button.click();
    await expect(button).toHaveAttribute('data-state', 'paused');
    await expectHeld(page);
  });
});

test.describe('the player, on a test build with a stand-in sample', () => {
  test('a story with a sample shows the card; one without shows nothing', async ({ page }) => {
    await open(page, WITH);
    const card = page.locator('[data-sample]');
    await expect(card).toBeVisible();
    await expect(card).toContainText('Hear the first two minutes');
    await expect(card.locator('[data-sample-time]')).toHaveText('2:00');
    await expect(page.getByRole('button', { name: `Play the first two minutes of ${TITLE}` })).toBeVisible();
    await expect(card.locator('audio')).toHaveAttribute('preload', 'none');
    await expect(card.locator('audio')).not.toHaveAttribute('autoplay', /.*/);

    await page.goto(`${SAMPLE}${WITHOUT}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('[data-sample]')).toHaveCount(0);
    await expect(page.locator('audio')).toHaveCount(0);
  });

  test('nothing is fetched before play; play and pause change the label and state; it counts down and resets', async ({ page }) => {
    const sounds = await open(page, WITH);
    await page.waitForLoadState('load');
    await page.waitForTimeout(500);
    expect(sounds).toEqual([]);

    const button = page.locator('[data-sample] button');
    await button.click();
    await expect(button).toHaveAttribute('data-state', 'playing');
    await expect(button).toHaveAttribute('aria-label', `Pause the first two minutes of ${TITLE}`);
    expect(sounds.some((u) => u.endsWith('/test-sample.m4a'))).toBe(true);
    await expect(page.locator('[data-sample-time]')).not.toHaveText('2:00');

    await expect.poll(() => page.locator('[data-sample] audio').evaluate((a) => a.currentTime)).toBeGreaterThan(0);
    await button.click();
    await expect(button).toHaveAttribute('data-state', 'paused');
    await expect(button).toHaveAttribute('aria-label', `Play the first two minutes of ${TITLE}`);
    await expectHeld(page);

    // Play on to the end (the stand-in is ten seconds): the finished end card
    // replaces the player card with the minutes left and Listen again.
    await button.click();
    await expect(button).toHaveAttribute('data-state', 'playing');
    const ended = page.locator('[data-sample-ended]');
    await expect(ended).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-sample]')).toBeHidden();
    expect(await ended.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await expect(ended.locator('[data-sample-ended-title]')).toBeFocused();
    await expect(button).toHaveAttribute('data-state', 'paused');
    await expect(page.locator('[data-sample-time]')).toHaveText('2:00');
    await expect(page.locator('[data-sample-fill]')).toHaveAttribute('style', /width: 0%/);
    await expect(page.locator('[data-sample-error]')).toBeEmpty();

    await expect(ended).toContainText(`That was two minutes of ${TITLE}.`);
    await expect(ended).toContainText('The whole 18 minutes are free in the app. No subscription needed.');
    await expect(ended).not.toContainText(/free trial|Premium/i);
    await expect(ended.locator('[data-sample-price-note]')).toHaveCount(0);
    await expect(ended.locator('a[data-store="apple"]')).toHaveAttribute('href', /ct=site_stories(&|$)/);
    await expect(ended.locator('a[data-store="apple"]')).toHaveAttribute('data-ct', 'site_st_genesis_end');
    await expect(ended.locator('a[data-store="play"]')).toHaveAttribute('href', playUrl('site_stories', 'site_st_genesis_end'));
    await expect(page.locator('[data-sample-live]')).toHaveText(
      `That was two minutes of ${TITLE}. The whole 18 minutes are free in the app. No subscription needed.`,
    );

    // Dismissing restores the player card and focuses the play button.
    await ended.locator('[data-sample-dismiss]').click();
    await expect(ended).toBeHidden();
    await expect(page.locator('[data-sample]')).toBeVisible();
    await expect(button).toBeFocused();
  });

  test('a Premium story page shows minutes left, trial terms, Listen again, its _end token and ppid when the sample ends', async ({ page }) => {
    const premiumRoute = '/stories/psalm-23-the-shepherd/';
    const premiumTitle = 'Psalm 23 — The Shepherd';
    const expectedBody =
      'The other 15 minutes are in the app with Premium: a 14\u2011day free trial for eligible new subscribers, then £4.99 a month or £34.99 a year unless you cancel.';
    await open(page, premiumRoute);

    const button = page.locator('[data-sample] button.sample-play');
    const ended = page.locator('[data-sample-ended]');
    const storyTrial = page.locator('.story-trial');
    await expect(storyTrial).toBeVisible();
    await expect(storyTrial).toContainText('then £4.99 a month or £34.99 a year unless you cancel.');

    await button.click();
    await expect(ended).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-sample]')).toBeHidden();
    expect(await ended.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await expect(ended.locator('[data-sample-ended-title]')).toBeFocused();
    await expect(ended).toContainText(`That was two minutes of ${premiumTitle}.`);
    await expect(ended).toContainText(expectedBody);
    await expect(ended.locator('[data-sample-price-note]')).toHaveText(
      'UK price on both stores. In the US, $4.99/month or $34.99/year is on the App Store only, and Google Play is $5.49/month or $37.99/year.',
    );
    await expect(ended).not.toContainText(/free app|No subscription needed/i);
    await expect(page.locator('[data-sample-live]')).toHaveText(
      `That was two minutes of ${premiumTitle}. ${expectedBody}`,
    );
    await expect(storyTrial).toBeHidden();

    const href = new URL(await ended.locator('a[data-store="apple"]').getAttribute('href'));
    expect(href.searchParams.get('ct')).toBe('site_stories');
    await expect(ended.locator('a[data-store="apple"]')).toHaveAttribute('data-ct', 'site_st_psalm_23_end');
    expect(href.searchParams.get('ppid')).toBe('fe89002d-946b-4bc9-b981-d5663935c1bf');
    await expect(ended.locator('a[data-store="play"]')).toHaveAttribute('href', playUrl('site_stories', 'site_st_psalm_23_end'));

    // Listen again hides the end card, restores the player and replays.
    const replayBtn = ended.locator('[data-sample-replay]');
    await expect(replayBtn).toBeVisible();
    const replayBox = await replayBtn.boundingBox();
    expect(replayBox.height).toBeGreaterThanOrEqual(44);
    await replayBtn.click();
    await expect(ended).toBeHidden();
    await expect(page.locator('[data-sample]')).toBeVisible();
    await expect(button).toHaveAttribute('data-state', 'playing');
    await expect(storyTrial).toBeVisible();
    await button.click();
    await expect(button).toHaveAttribute('data-state', 'paused');
  });

  test('it works from the keyboard, and a screen reader hears the time left', async ({ page }) => {
    await open(page, WITH);
    const button = page.getByRole('button', { name: `Play the first two minutes of ${TITLE}` });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-sample] button')).toHaveAttribute('data-state', 'playing');
    await expect.poll(() => page.locator('[data-sample] audio').evaluate((a) => a.currentTime)).toBeGreaterThan(0);
    await page.keyboard.press('Space');
    await expect(page.locator('[data-sample] button')).toHaveAttribute('data-state', 'paused');
    await expectHeld(page);
    await expect(page.locator('.sample-time')).toContainText('Time left:');
  });

  test('shown again from the back-forward cache, the card is at rest', async ({ page }) => {
    await open(page, WITH);
    const button = page.locator('[data-sample] button');
    await button.click();
    await expect(page.locator('[data-sample-time]')).not.toHaveText('2:00');
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await expect(button).toHaveAttribute('data-state', 'paused');
    await expect(button).toHaveAttribute('aria-label', `Play the first two minutes of ${TITLE}`);
    await expect(page.locator('[data-sample-time]')).toHaveText('2:00');
    await expect(page.locator('[data-sample-fill]')).toHaveAttribute('style', /width: 0%/);
    expect(await page.locator('[data-sample] audio').evaluate((a) => ({ paused: a.paused, at: a.currentTime }))).toEqual({ paused: true, at: 0 });
  });

  test('after a failed load and a return from the cache, the next press tries again', async ({ page }) => {
    const sounds = await open(page, MISSING);
    const button = page.locator('[data-sample] button');
    const line = page.locator('[data-sample-error]');
    await button.click();
    await expect(line).not.toBeEmpty();
    await expect.poll(() => sounds.length).toBe(1);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await expect(line).toBeEmpty();
    await button.click();
    await expect.poll(() => sounds.length).toBe(2);
    await expect(line).toHaveText('The sample didn’t load. Try again, or listen in the app.');
  });

  test('the play button is at least 44 by 44', async ({ page }) => {
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await open(page, WITH);
      const box = await page.locator('[data-sample] button').boundingBox();
      expect(box.width, `width at ${width}`).toBeGreaterThanOrEqual(44);
      expect(box.height, `height at ${width}`).toBeGreaterThanOrEqual(44);
    }
  });

  test('a sample that fails to load says so in a line and leaves the page alone', async ({ page }) => {
    await open(page, MISSING);
    const button = page.locator('[data-sample] button');
    await button.click();
    await expect(page.locator('[data-sample-error]')).toHaveText('The sample didn’t load. Try again, or listen in the app.');
    await expect(button).toHaveAttribute('data-state', 'paused');
    await expect(page.locator('[data-sample-time]')).toHaveText('2:00');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('.story-b a[data-store="apple"]')).toBeVisible();
    await expect(page.locator('.story-b a[data-store="play"]')).toBeVisible();
    // Pressing play again tries again.
    await button.click();
    await expect(page.locator('[data-sample-error]')).toHaveText('The sample didn’t load. Try again, or listen in the app.');
  });

  for (const width of [390, 1280]) {
    test(`the card sits under the buttons at ${width} wide, with no sideways scroll`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, WITH);
      const buttons = await page.locator('.story-b').boundingBox();
      const card = await page.locator('[data-sample]').boundingBox();
      const art = await page.locator('.story-art').boundingBox();
      const small = await page.locator('.story-p').boundingBox();
      expect(card.y).toBeGreaterThan(buttons.y + buttons.height - 1);
      expect(small.y).toBeGreaterThan(card.y + card.height - 1);
      if (width < 1024) expect(art.y).toBeGreaterThan(card.y + card.height - 1);
      else expect(art.x).toBeGreaterThan(card.x + card.width);
      expect(card.width).toBeLessThanOrEqual(520);
      const scroll = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(scroll).toBeLessThanOrEqual(0);
    });
  }

  test('without JavaScript a page with a sample looks like one without', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
    await page.route('https://fonts.gstatic.com/**', (r) => r.abort());
    await page.route('https://static.cloudflareinsights.com/**', (r) => r.abort());
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      const heights = [];
      for (const origin of [SHIPPED, SAMPLE]) {
        await page.goto(`${origin}${WITHOUT}`, { waitUntil: 'load' });
        if (origin === SHIPPED) {
          await expect(page.locator('[data-sample]')).toBeHidden();
        } else {
          await expect(page.locator('[data-sample]')).toHaveCount(0);
        }
        heights.push(await page.evaluate(() => [document.documentElement.scrollHeight, document.querySelector('.story-p').getBoundingClientRect().top]));
      }
      expect(heights[0], `at ${width}`).toEqual(heights[1]);
    }
    await context.close();
  });

  test('a story page with the player has no serious or critical axe violations', async ({ page }) => {
    await open(page, WITH);
    await expect(page.locator('[data-sample]')).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    const bad = results.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
    expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
  });
});
