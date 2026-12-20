import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'dist');

// Every former placeholder route now has a real page. Add a route here only
// if the nav links to it before its page exists.
const knownDeadLinks = new Set([]);

const requiredAssets = [
  '/assets/home-hero-sunrise-20260602.png',
  '/assets/home-hero-sunrise-20260602.webp',
  '/assets/childrens-stories-hero-20260602.png',
  '/assets/childrens-stories-hero-20260602.webp',
  '/assets/bible-bedtime-logo-20260520.png',
  '/assets/bible-bedtime-logo-20260520.webp',
  '/assets/icon-book-20260602.png',
  '/assets/icon-cross-20260602.png',
  '/assets/icon-people-20260602.png',
  '/assets/leaf-decoration-20260602.png',
  '/assets/leaf-decoration-20260602.webp',
  '/assets/og-app-20260918.jpg',
  '/assets/app/hero-shepherd-dusk.webp',
  '/assets/app/hero-shepherd-dusk-900.webp',
  '/assets/app/01-tonight.webp',
  '/assets/app/02-daily-teaching.webp',
  '/assets/app/03-library.webp',
  '/assets/app/04-genesis-detail.webp',
  '/assets/app/05-now-playing.webp',
  '/assets/app/06-offline-audio.webp',
  '/assets/app/story-genesis.webp',
  '/assets/app/story-joseph.webp',
  '/assets/app/story-storm.webp',
  '/assets/bible-bedtimes-mark-20261127.png',
  '/assets/bible-bedtimes-mark-20261127.webp',
  '/assets/favicon-20261127.png',
  '/assets/apple-touch-icon-20261127.png',
  '/assets/download-qr-20261127.svg',
  '/assets/app/app-tonight-20261204.webp',
  '/assets/app/app-now-playing-20261204.webp',
  '/assets/app/app-stories-20261204.webp',
  '/assets/app/app-genesis-20261204.webp',
  '/assets/app/app-daily-scripture-20261204.webp',
  '/assets/app/app-sleep-timer-20261204.webp',
  '/assets/app/app-saved-downloads-20261204.webp',
];

const PRICE_TEXT =
  '£4.99/month or £34.99/year in the UK. In the US, $4.99/month or $34.99/year is on the App Store only, and Google Play is $5.49/month or $37.99/year.';
const PRICE_US_NOTE =
  'UK price on both stores. In the US, $4.99/month or $34.99/year is on the App Store only, and Google Play is $5.49/month or $37.99/year.';

const fontPages = [
  'index.html',
  'daily-scriptures/index.html',
  'devotionals/index.html',
  'download/index.html',
  'terms/index.html',
  'privacy/index.html',
  'privacy/bible-bedtimes-android/index.html',
  'privacy/bible-bedtimes-ios/index.html',
  'privacy/bible-bedtime-espanol-ios/index.html',
  'app/index.html',
  'platform-info/index.html',
];

function listFiles(dir, predicate) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const filePath = path.join(dir, entry.name);
    if (entry.isDirectory()) return listFiles(filePath, predicate);
    return predicate(filePath) ? [filePath] : [];
  });
}

function distPathForHref(href) {
  const urlPath = href.replace(/[?#].*$/, '');
  const decoded = decodeURIComponent(urlPath);
  const withoutLeadingSlash = decoded.replace(/^\//, '');
  const asDirectoryIndex = path.join(dist, withoutLeadingSlash, 'index.html');
  const asFile = path.join(dist, withoutLeadingSlash);
  const asHtml = path.join(dist, `${withoutLeadingSlash.replace(/\/$/, '')}.html`);

  if (fs.existsSync(asDirectoryIndex)) return asDirectoryIndex;
  if (fs.existsSync(asFile)) return asFile;
  if (fs.existsSync(asHtml)) return asHtml;
  return null;
}

test.describe('static output contract', () => {
  test('CNAME and .nojekyll are present for GitHub Pages', () => {
    expect(fs.readFileSync(path.join(dist, 'CNAME'), 'utf8').trim()).toBe('biblebedtime.uk');
    expect(fs.existsSync(path.join(dist, '.nojekyll'))).toBe(true);
  });

  test('every HTML route has exactly one h1, title, and meta description', () => {
    const htmlFiles = listFiles(dist, (filePath) => filePath.endsWith('.html'));
    const failures = [];

    for (const filePath of htmlFiles) {
      const html = fs.readFileSync(filePath, 'utf8');
      const relative = path.relative(dist, filePath);
      const h1Count = (html.match(/<h1\b/gi) ?? []).length;
      const title = html.match(/<title>([^<]+)<\/title>/i)?.[1]?.trim() ?? '';
      const description = html.match(/<meta\s+name=["']description["'][^>]*content=["']([^"']+)["'][^>]*>/i)?.[1]?.trim() ?? '';

      if (h1Count !== 1) failures.push(`${relative}: expected 1 h1, found ${h1Count}`);
      if (!title) failures.push(`${relative}: missing or empty <title>`);
      if (!description) failures.push(`${relative}: missing or empty meta description`);
    }

    expect(failures).toEqual([]);
  });

  test('internal anchor links resolve, except documented placeholder routes', () => {
    const htmlFiles = listFiles(dist, (filePath) => filePath.endsWith('.html'));
    const broken = [];
    const confirmedKnownDeadLinks = new Set();

    for (const filePath of htmlFiles) {
      const html = fs.readFileSync(filePath, 'utf8');
      const relative = path.relative(dist, filePath);
      const hrefs = [...html.matchAll(/<a\b[^>]*\shref=["']([^"']+)["'][^>]*>/gi)]
        .map((match) => match[1])
        .filter((href) => href.startsWith('/') && !href.startsWith('//'));

      for (const href of hrefs) {
        const urlPath = href.replace(/[?#].*$/, '');
        if (knownDeadLinks.has(urlPath)) {
          confirmedKnownDeadLinks.add(urlPath);
          continue;
        }
        if (!distPathForHref(urlPath)) broken.push(`${relative}: ${href}`);
      }
    }

    expect(broken).toEqual([]);
    expect([...confirmedKnownDeadLinks].sort()).toEqual([...knownDeadLinks].sort());
  });

  test('Meta Ads OAuth callback is a fixed local PKCE bridge', () => {
    const html = fs.readFileSync(path.join(dist, 'meta-ads-oauth/index.html'), 'utf8');

    expect(html).toContain('http://127.0.0.1:64321/callback');
    expect(html).toContain("params.get('state')?.trim()");
    expect(html).toContain("params.get('code')?.trim()");
    expect(html).toContain("params.get('error')?.trim()");
    expect(html).toContain('Boolean(code) !== Boolean(error)');
    expect(html).toContain("window.history.replaceState(null, '', window.location.pathname)");
    expect(html).toContain('const allowedParams = [');
    expect(html).toContain('window.location.replace(destination.toString())');
    expect(html).not.toContain('destination.search = window.location.search');
    expect(html).not.toMatch(/params\.get\(['"](?:redirect|return|next|url)/i);
    expect(html).not.toContain('localStorage');
    expect(html).not.toContain('sessionStorage');
  });

  test('required hero, logo, and feature assets exist in dist', () => {
    const missing = requiredAssets.filter((assetPath) => !fs.existsSync(path.join(dist, assetPath)));
    expect(missing).toEqual([]);
  });

  test('Spanish iOS privacy page is app-specific and does not inherit the social OAuth policy', () => {
    const html = fs.readFileSync(path.join(dist, 'privacy/bible-bedtime-espanol-ios/index.html'), 'utf8');

    expect(html).toContain('<html lang="es-MX">');
    expect(html).toContain('uk.biblebedtime.espanol');
    expect(html).toContain('contenido-es.biblebedtime.uk');
    expect(html).toContain('StoreKit');
    expect(html).toContain('No usamos SDK de analítica');
    expect(html).toContain('https://biblebedtime.uk/privacy/bible-bedtime-espanol-ios/');
    expect(html).not.toContain('OAuth tokens');
    expect(html).not.toContain('official TikTok profile');
  });

  test('English iOS privacy page exists and covers the app, not the publishing accounts', () => {
    const html = fs.readFileSync(path.join(dist, 'privacy/bible-bedtimes-ios/index.html'), 'utf8');

    expect(html).toContain('<html lang="en">');
    expect(html.match(/<h1[^>]*>([^<]+)<\/h1>/)[1]).toBe('Privacy policy');
    expect(html).toContain('<title>Bible Bedtimes iOS Privacy Policy</title>');
    expect(html).toContain('https://biblebedtime.uk/privacy/bible-bedtimes-ios/');
    expect(html).toContain('uk.biblebedtime</code>');
    expect(html).toContain('Last updated: 27 November 2026');
    expect(html).toContain('sends no usage counts');
    expect(html).toContain('href="/support/"');
    expect(html).toContain('href="/privacy/bible-bedtime-espanol-ios/"');
    expect(html).toContain('href="/privacy/"');
    expect(html).not.toContain('OAuth tokens');
    expect(html).not.toContain('official TikTok profile');
  });

  test('English Android privacy page exists and covers the Google Play app, not the publishing accounts', () => {
    const html = fs.readFileSync(path.join(dist, 'privacy/bible-bedtimes-android/index.html'), 'utf8');
    const normalized = html.replace(/\s+/g, ' ');

    expect(html).toContain('<html lang="en">');
    expect(html.match(/<h1[^>]*>([^<]+)<\/h1>/)[1]).toBe('Privacy policy');
    expect(html).toContain('<title>Bible Bedtimes Android Privacy Policy</title>');
    expect(html).toContain('https://biblebedtime.uk/privacy/bible-bedtimes-android/');
    expect(html).toContain('uk.biblebedtime</code>');
    expect(normalized).toContain('HandyAndy3d');
    expect(normalized).toContain('Last updated: 8 December 2026');
    expect(normalized).toContain('sends no usage counts or telemetry');
    expect(normalized).toContain('Advertising ID');
    expect(normalized).toContain('https://content.biblebedtime.uk');
    expect(normalized).toContain('Google Play Billing');
    expect(normalized).toContain('RSA purchase signature');
    expect(normalized).toContain('72 hours');
    expect(normalized).toContain('POST_NOTIFICATIONS');
    expect(normalized).toContain('datastore/user.preferences_pb');
    expect(normalized).toContain('datastore/device.preferences_pb');
    expect(normalized).toContain('noBackupFilesDir/offline-audio/');
    expect(normalized).toContain('Google Play In-App Review');
    expect(normalized).toContain('targets adults (18+)');
    expect(html).toContain('https://play.google.com/store/account/subscriptions');
    expect(html).toContain('https://support.google.com/googleplay/answer/2479637');
    expect(html).toContain('mailto:andydunn@mail.grokbot.com');
    expect(html).toContain('href="/support/"');
    expect(html).toContain('href="/privacy/bible-bedtimes-ios/"');
    expect(html).toContain('href="/privacy/bible-bedtime-espanol-ios/"');
    expect(html).toContain('href="/privacy/"');
    expect(normalized).not.toContain('OAuth tokens');
    expect(normalized).not.toContain('official TikTok profile');
    expect(normalized).not.toContain('Signpost Digital Ltd');
  });

  test('footer Privacy opens the English app policy on English pages and the Spanish one on Spanish pages', () => {
    const footerPrivacy = (rel) => {
      const html = fs.readFileSync(path.join(dist, rel), 'utf8');
      const footer = html.match(/<footer[\s\S]*<\/footer>/)[0];
      return [...footer.matchAll(/href="(\/privacy\/[^"]*)"/g)].map((m) => m[1]);
    };
    for (const rel of ['index.html', 'terms/index.html', 'privacy/index.html', 'privacy/bible-bedtimes-android/index.html', 'privacy/bible-bedtimes-ios/index.html']) {
      expect(footerPrivacy(rel), rel).toEqual(['/privacy/']);
    }
    expect(footerPrivacy('privacy/bible-bedtime-espanol-ios/index.html')).toEqual(['/privacy/bible-bedtime-espanol-ios/']);
  });

  test('/privacy/ points app users to the Android and iOS policies at the top', () => {
    const html = fs.readFileSync(path.join(dist, 'privacy/index.html'), 'utf8');
    const main = html.match(/<main[\s\S]*<\/main>/)[0];
    expect(main).toContain('Last updated: 8 December 2026');
    expect(main).toContain('uk.biblebedtime');
    expect(main).toContain('HandyAndy3d');
    expect(main).toContain('href="/privacy/bible-bedtimes-android/">Bible Bedtimes Android Privacy Policy</a>');
    expect(main).toContain('Looking for the Bible Bedtimes iPhone and iPad app policy?');
    expect(main).toContain('href="/privacy/bible-bedtimes-ios/">Bible Bedtimes iOS Privacy Policy</a>');
    expect(main.indexOf('href="/privacy/bible-bedtimes-android/"')).toBeLessThan(main.indexOf('Information We Access'));
    expect(main).toContain('mailto:andydunn@mail.grokbot.com');
  });

  test('/terms/ covers the Bible Bedtimes app and Premium on Google Play while keeping social-channel terms', () => {
    const html = fs.readFileSync(path.join(dist, 'terms/index.html'), 'utf8');
    const main = html.match(/<main[\s\S]*<\/main>/)[0];
    expect(main).toContain('Last updated: 8 December 2026');
    expect(main).toContain('Bible Bedtimes App and Premium on Google Play');
    expect(main).toContain('uk.biblebedtime</code>');
    expect(main).toContain('HandyAndy3d');
    expect(main).toContain('auto-renewing subscription');
    expect(main).toContain('14-day free trial');
    expect(main).toContain('renews automatically');
    expect(main).toContain('https://play.google.com/store/account/subscriptions');
    expect(main).toContain('https://support.google.com/googleplay/answer/2479637');
    expect(main).toContain('Use of Content');
    expect(main).toContain('Official Channels');
    expect(main).toContain('Platform Terms');
    expect(main).toContain('mailto:andydunn@mail.grokbot.com');
  });

  test('/support/ covers Android and Google Play manage, cancel, restore, and contact email', () => {
    const html = fs.readFileSync(path.join(dist, 'support/index.html'), 'utf8');
    const main = html.match(/<main[\s\S]*<\/main>/)[0];
    expect(main).toContain('Last updated: 8 December 2026');
    expect(main).toContain('Android and Google Play');
    expect(main).toContain('Settings → Restore purchases');
    expect(main).toContain('https://play.google.com/store/account/subscriptions');
    expect(main).toContain('https://support.google.com/googleplay/answer/2479637');
    expect(main).toContain('href="/privacy/bible-bedtimes-android/"');
    expect(main).toContain('mailto:andydunn@mail.grokbot.com');
  });

  test('the app privacy policies stay linked from the English pages, llms.txt, and sitemap', () => {
    for (const rel of ['privacy/index.html', 'privacy/bible-bedtimes-ios/index.html', 'privacy/bible-bedtimes-android/index.html']) {
      const html = fs.readFileSync(path.join(dist, rel), 'utf8');
      expect(html, rel).toContain('href="/privacy/bible-bedtime-espanol-ios/"');
    }
    const llms = fs.readFileSync(path.join(dist, 'llms.txt'), 'utf8');
    const sitemap = fs.readFileSync(path.join(dist, 'sitemap-0.xml'), 'utf8');
    for (const slug of ['privacy/bible-bedtimes-android', 'privacy/bible-bedtimes-ios', 'privacy/bible-bedtime-espanol-ios']) {
      expect(llms, slug).toContain(`(https://biblebedtime.uk/${slug}/)`);
      expect(sitemap, slug).toContain(`<loc>https://biblebedtime.uk/${slug}/</loc>`);
    }
  });

  test('English app acquisition links point to verified iOS and Android listings while legacy /app remains intact', () => {
    const listing = 'https://apps.apple.com/app/apple-store/id6773492861?pt=128800181';
    const playListing = 'https://play.google.com/store/apps/details?id=uk.biblebedtime';
    const home = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
    const download = fs.readFileSync(path.join(dist, 'download/index.html'), 'utf8');
    const downloadMain = download.match(/<main[\s\S]*<\/main>/)[0];
    const legacy = fs.readFileSync(path.join(dist, 'app/index.html'), 'utf8');
    const spanishPrivacy = fs.readFileSync(path.join(dist, 'privacy/bible-bedtime-espanol-ios/index.html'), 'utf8');

    expect(home).toContain(listing);
    expect(home).toContain(playListing);
    expect(home).toContain('href="/download/"');
    expect(download).toContain(listing);
    expect(download).toContain(playListing);
    expect(download).toContain('Three complete stories');
    expect(download).not.toMatch(/5-star|coming soon/i);
    // Both chooser blocks carry the shared trial line, and Optional Premium repeats the 14-day free trial.
    expect(downloadMain.match(/14\u2011day free trial/gi)).toHaveLength(3);
    expect(downloadMain).toContain(`${PRICE_TEXT} Each plan includes a 14\u2011day free trial. The App Store and Google Play show your local price and renewal terms before you subscribe.`);
    expect(download).not.toContain('mzstatic.com');
    expect(legacy).toContain('Open TikTok');
    expect(spanishPrivacy).toContain('Empieza gratis');
    expect(spanishPrivacy).not.toContain(playListing);
    expect(spanishPrivacy).not.toContain('utm_');
  });

  test('every English App Store link is a tracked campaign link with a family ct and a placement token', () => {
    const htmlFiles = listFiles(dist, (filePath) => filePath.endsWith('.html'))
      .filter((filePath) => !/[\\/](app|platform-info|callback|meta-ads-oauth|privacy[\\/]bible-bedtime-espanol-ios)[\\/]/.test(filePath));
    const campaigns = new Set();
    const families = new Set();
    for (const filePath of htmlFiles) {
      const html = fs.readFileSync(filePath, 'utf8');
      // Placement tokens live on each App Store badge's data-ct (Google Play's utm_content).
      for (const m of html.matchAll(/<a\b[^>]*href="https:\/\/apps\.apple\.com\/app\/apple-store\/[^"]+"[^>]*>/g)) {
        const placement = m[0].match(/data-ct="([a-z0-9_]+)"/)?.[1];
        if (placement) campaigns.add(placement);
      }
      const hrefs = [...html.matchAll(/href="(https:\/\/apps\.apple\.com\/[^"]+)"/g)].map((m) => m[1].replaceAll('&amp;', '&'));
      for (const href of hrefs) {
        const url = new URL(href);
        // The comparison page links each other app's own App Store page.
        if (!url.pathname.endsWith('/id6773492861') && filePath.endsWith(path.join('christian-sleep-app-comparison', 'index.html'))) {
          expect(url.pathname, href).toMatch(/^\/us\/app\/[a-z0-9-]+\/id\d+$/);
          continue;
        }
        expect(url.pathname, filePath).toBe('/app/apple-store/id6773492861');
        expect(url.searchParams.get('pt'), `${filePath} ${href}`).toBe('128800181');
        expect(url.searchParams.get('mt'), `${filePath} ${href}`).toBe('8');
        const ct = url.searchParams.get('ct');
        // One of seven reader-intent families (App Store Connect privacy thresholds).
        expect(['site_prayers', 'site_sleep_stories', 'site_psalms_verses', 'site_kids', 'site_stories', 'site_home', 'site_download'], `${filePath} ${href}`).toContain(ct);
        families.add(ct);
      }
    }
    expect(families.size).toBe(7);
    for (const ct of [
      'site_header',
      'site_home_hero',
      'site_home_gallery',
      'site_home_final',
      'site_download_top',
      'site_download_bottom',
      'site_devotionals',
      'site_daily_scriptures',
      'site_bible_stories',
      'site_about',
      'site_guide_sleep_stories',
      'site_guide_sleep_stories_top',
      'site_guide_verses_sleep',
      'site_guide_verses_sleep_top',
      'site_guide_psalms_sleep',
      'site_guide_psalms_sleep_top',
      'site_guide_prayers',
      'site_guide_prayers_top',
      'site_compare',
      'site_kids',
    ]) {
      expect(campaigns.has(ct), ct).toBe(true);
    }

    const playListing = 'https://play.google.com/store/apps/details?id=uk.biblebedtime';
    for (const filePath of htmlFiles) {
      if (filePath.endsWith(path.join('childrens-stories', 'index.html'))) continue;
      const html = fs.readFileSync(filePath, 'utf8');
      const playHrefs = [...html.matchAll(/href="(https:\/\/play\.google\.com\/[^"]+)"/g)].map((m) => m[1].replaceAll('&amp;', '&'));
      const downloadHrefs = playHrefs.filter((href) => !href.includes('/store/account/subscriptions'));
      expect(downloadHrefs.length, `${filePath} missing Google Play link`).toBeGreaterThan(0);
      // Visible buttons carry campaign tags; the bare listing stays only in structured data.
      for (const href of downloadHrefs) expect(href.startsWith(`${playListing}&referrer=utm_source%3Dbiblebedtime.uk%26utm_medium%3Dreferral%26`), `${filePath} ${href}`).toBe(true);
      expect(html, `${filePath} stale coming soon text`).not.toMatch(/coming soon/i);
    }
  });

  test('search guides are linked from the footer, carry FAQ + breadcrumb schema and quote KJV text', () => {
    const guides = ['bible-sleep-stories', 'bible-verses-for-sleep', 'psalms-for-sleep', 'bedtime-prayers-for-adults', 'bible-bedtime-stories-for-kids', 'christian-sleep-app-comparison'];
    const home = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
    const footer = home.match(/<footer[\s\S]*<\/footer>/)[0];
    const llms = fs.readFileSync(path.join(dist, 'llms.txt'), 'utf8');
    const sitemap = fs.readFileSync(path.join(dist, 'sitemap-0.xml'), 'utf8');
    for (const slug of guides) {
      const html = fs.readFileSync(path.join(dist, `${slug}/index.html`), 'utf8');
      expect(home, slug).toContain(`href="/${slug}/"`);
      expect(footer, slug).toContain(`href="/${slug}/"`);
      expect(llms, slug).toContain(`(https://biblebedtime.uk/${slug}/)`);
      expect(sitemap, slug).toContain(`<loc>https://biblebedtime.uk/${slug}/</loc>`);
      const article = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1])).find((d) => d['@type'] === 'Article');
      expect(article?.dateModified, slug).toMatch(/^\d{4}-\d{2}-\d{2}/);
      expect(article.dateModified >= article.datePublished, slug).toBe(true);
      expect(html, slug).toContain('"@type":"FAQPage"');
      expect(html, slug).toContain('"@type":"BreadcrumbList"');
      expect(html.match(/<h1[\s>]/g), slug).toHaveLength(1);
    }
    const verses = fs.readFileSync(path.join(dist, 'bible-verses-for-sleep/index.html'), 'utf8');
    expect(verses).toContain('I will both lay me down in peace, and sleep: for thou, LORD, only makest me dwell in safety.');
    const stories = fs.readFileSync(path.join(dist, 'bible-sleep-stories/index.html'), 'utf8');
    expect(stories).toContain('Genesis — Creation and Eden');
    expect(stories).not.toMatch(/5-star|coming soon/i);
    expect(stories).toContain('https://play.google.com/store/apps/details?id=uk.biblebedtime');
    expect(stories).toContain('Get it on Google Play');
    expect(stories).toContain('Three stories stay free. Premium has a 14\u2011day free trial for eligible new subscribers, then £4.99 a month or £34.99 a year unless you cancel.');
  });

  test('meta descriptions are 160 characters or fewer', () => {
    const decode = (text) => text.replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"');
    const tooLong = listFiles(dist, (filePath) => filePath.endsWith('.html'))
      .map((filePath) => {
        const html = fs.readFileSync(filePath, 'utf8');
        const description = decode(html.match(/<meta\s+name=["']description["'][^>]*content=["']([^"']+)["']/i)?.[1] ?? '');
        return { page: path.relative(dist, filePath), length: [...description].length };
      })
      .filter((d) => d.length > 160);
    expect(tooLong).toEqual([]);
  });

  test('llms.txt follows the llmstxt.org shape and links only to real pages', () => {
    const text = fs.readFileSync(path.join(dist, 'llms.txt'), 'utf8');
    const lines = text.split('\n');
    expect(lines[0]).toBe('# Bible Bedtimes');
    expect(lines[2]).toMatch(/^> \S/);
    expect(text).toMatch(/^## /m);
    const links = [...text.matchAll(/^- \[[^\]]+\]\((https:\/\/[^)]+)\)/gm)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(10);
    const missing = links
      .filter((url) => url.startsWith('https://biblebedtime.uk/'))
      .filter((url) => !distPathForHref(new URL(url).pathname));
    expect(missing).toEqual([]);
    expect(text).not.toMatch(/5-star|coming soon/i);
    expect(text).toContain('for iPhone, iPad and Android');
    expect(text).toContain('(https://play.google.com/store/apps/details?id=uk.biblebedtime)');
    expect(text).toContain('Bible Bedtimes is a different app from ‘Bedtime Bible’.');
    expect(text).toContain(`${PRICE_TEXT} Each plan includes a 14-day free trial`);
    expect(text).not.toMatch(/£4\.99\s*\/\s*\$4\.99|£34\.99\s*\/\s*\$34\.99/);
    expect(text).not.toContain('\u2011');
    expect(text).toContain('Christian sleep app');
    expect(text).toContain('All night (up to 10 hours)');
    expect(text).toContain('Made in the UK');
    expect(text).toContain('Contact: https://biblebedtime.uk/support/');
    // The stories are retellings; only the Daily Scripture passage is KJV text.
    expect(text).not.toMatch(/stories (are|in) (the )?(KJV|King James)/i);
  });

  test('home and About carry WebSite, Organization, app and AboutPage schema', () => {
    const jsonLd = (file) =>
      [...fs.readFileSync(path.join(dist, file), 'utf8').matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
        .flatMap((m) => {
          const data = JSON.parse(m[1]);
          return data['@graph'] ?? [data];
        });
    const home = jsonLd('index.html');
    const homeTypes = home.map((d) => d['@type']);
    for (const type of ['WebSite', 'Organization', 'MobileApplication', 'FAQPage']) expect(homeTypes, type).toContain(type);
    for (const type of ['WebSite', 'Organization']) {
      const item = home.find((d) => d['@type'] === type);
      expect(item.name, type).toBe('Bible Bedtimes');
      expect(item.alternateName, type).toEqual(['Bible Bedtime', 'biblebedtime.uk']);
    }
    const app = home.find((d) => d['@type'] === 'MobileApplication');
    expect(app.operatingSystem).toBe('iOS, iPadOS, Android');
    expect(app.installUrl).toContain('https://play.google.com/store/apps/details?id=uk.biblebedtime');
    expect(app.sameAs).toContain('https://play.google.com/store/apps/details?id=uk.biblebedtime');
    expect(app.contentRating).toBe('4+');
    expect(app.aggregateRating).toBeUndefined();
    expect(app.featureList.length).toBeGreaterThan(3);
    expect(app.screenshot.length).toBeGreaterThan(0);
    for (const shot of app.screenshot) expect(fs.existsSync(path.join(dist, new URL(shot).pathname)), shot).toBe(true);
    const subOffers = app.offers.filter((o) => o.category === 'subscription');
    const subs = subOffers.map((o) => `${o.priceCurrency} ${o.price} ${o.priceSpecification.billingDuration} ${o.eligibleRegion.name}`);
    expect(subs.sort()).toEqual([
      'GBP 34.99 P1Y GB',
      'GBP 4.99 P1M GB',
      'USD 34.99 P1Y US',
      'USD 37.99 P1Y US',
      'USD 4.99 P1M US',
      'USD 5.49 P1M US',
    ]);
    for (const offer of subOffers) {
      expect(offer.name).toContain('14-day free trial');
      expect(offer.name).not.toContain('\u2011');
      if (offer.priceCurrency === 'GBP') {
        expect(offer.name).toContain('App Store and Google Play');
      } else if (offer.price === '4.99' || offer.price === '34.99') {
        expect(offer.name).toContain('App Store only');
        expect(offer.name).not.toContain('Google Play');
        expect(offer.url).toBe('https://apps.apple.com/gb/app/bible-bedtimes/id6773492861');
      } else {
        expect(['5.49', '37.99']).toContain(offer.price);
        expect(offer.name).toContain('Google Play');
        expect(offer.name).not.toContain('App Store');
        expect(offer.url).toBe('https://play.google.com/store/apps/details?id=uk.biblebedtime');
      }
    }
    const about = jsonLd('about/index.html').find((d) => d['@type'] === 'AboutPage');
    expect(about?.mainEntity?.['@type']).toBe('Organization');
    expect(about?.mainEntity?.sameAs).toContain('https://apps.apple.com/gb/app/bible-bedtimes/id6773492861');
    expect(about?.mainEntity?.sameAs).toContain('https://play.google.com/store/apps/details?id=uk.biblebedtime');
  });

  test('sitemap lastmod, when present, is a real past date', () => {
    const xml = fs.readFileSync(path.join(dist, 'sitemap-0.xml'), 'utf8');
    for (const [, value] of xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) {
      const date = new Date(value);
      expect(Number.isNaN(date.getTime()), value).toBe(false);
      expect(date.getTime(), value).toBeLessThanOrEqual(Date.now());
    }
  });

  test('retired children bedtime routes and offers are absent from published pages', () => {
    // /childrens-stories/ survives only as a pointer to /stories/ (Pages cannot redirect).
    const pointer = fs.readFileSync(path.join(dist, 'childrens-stories/index.html'), 'utf8');
    expect(pointer).toContain('<meta http-equiv="refresh" content="0; url=https://biblebedtime.uk/stories/">');
    expect(pointer).toContain('<link rel="canonical" href="https://biblebedtime.uk/stories/">');
    expect(pointer).not.toContain('apple-itunes-app');
    expect(fs.readFileSync(path.join(dist, 'sitemap-0.xml'), 'utf8')).not.toContain('childrens-stories');
    expect(fs.existsSync(path.join(dist, 'childrens-emails/index.html'))).toBe(false);

    const htmlFiles = listFiles(dist, (filePath) => filePath.endsWith('.html'));
    for (const filePath of htmlFiles) {
      const html = fs.readFileSync(filePath, 'utf8');
      expect(html, filePath).not.toMatch(/childrens-(?:stories|emails)|personalised bedtime stories for children|Children's Stories/i);
    }
  });

  test('Daily Scriptures shows an app-sourced sample, not a fabricated live verse', () => {
    const html = fs.readFileSync(path.join(dist, 'daily-scriptures/index.html'), 'utf8');
    expect(html).toContain('Sample passage · Psalm 23:1');
    expect(html).toContain('Psalm 23:1');
    expect(html).toContain('The LORD is my shepherd; I shall not want.');
    expect(html).toContain('This is an example, not today’s live passage.');
    expect(html).toContain('href="/download/"');
  });

  test('Meta Ads OAuth callback forwards only allowed parameters to the fixed local endpoint', async ({ page }) => {
    let callbackUrl = '';
    await page.route('http://127.0.0.1:64321/**', async (route) => {
      callbackUrl = route.request().url();
      await route.fulfill({ status: 200, body: 'local callback' });
    });

    await page.goto('/meta-ads-oauth/?code=abc%2B123&state=s1&redirect=https%3A%2F%2Fevil.example');
    await expect.poll(() => callbackUrl).not.toBe('');

    const callback = new URL(callbackUrl);
    expect(`${callback.origin}${callback.pathname}`).toBe('http://127.0.0.1:64321/callback');
    expect(callback.searchParams.get('code')).toBe('abc+123');
    expect(callback.searchParams.get('state')).toBe('s1');
    expect(callback.searchParams.has('redirect')).toBe(false);
  });

  test('Meta Ads OAuth callback scrubs rejected responses without forwarding them', async ({ page }) => {
    let callbackCalled = false;
    await page.route('http://127.0.0.1:64321/**', async (route) => {
      callbackCalled = true;
      await route.fulfill({ status: 200, body: 'unexpected callback' });
    });

    await page.goto('/meta-ads-oauth/?code=secret-without-state');
    await expect(page).toHaveURL('http://127.0.0.1:18765/meta-ads-oauth/');
    await expect(page.locator('#message')).toContainText('No valid Meta authorization response');
    expect(await page.textContent('body')).not.toContain('secret-without-state');
    expect(callbackCalled).toBe(false);
  });

  test('required pages include a loadable Google Fonts stylesheet', async () => {
    const failures = [];

    for (const relativePath of fontPages) {
      const html = fs.readFileSync(path.join(dist, relativePath), 'utf8');
      const fontHref = html.match(/<link\s+[^>]*href=["'](https:\/\/fonts\.googleapis\.com\/css2[^"']+)["'][^>]*>/i)?.[1]
        ?? '';

      if (!fontHref.includes('Cormorant+Garamond') || !fontHref.includes('family=Inter')) {
        failures.push(`${relativePath}: missing Cormorant Garamond + Inter Google Fonts stylesheet`);
        continue;
      }

      if (relativePath === 'daily-scriptures/index.html' || relativePath === 'devotionals/index.html') {
        if (!fontHref.includes('EB+Garamond')) failures.push(`${relativePath}: missing EB Garamond reading font`);
      } else if (fontHref.includes('EB+Garamond')) {
        failures.push(`${relativePath}: unexpected EB Garamond font loaded outside devotional reading pages`);
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8_000);
      try {
        const response = await fetch(fontHref.replaceAll('&amp;', '&'), { signal: controller.signal });
        if (!response.ok) failures.push(`${relativePath}: Google Fonts returned HTTP ${response.status}`);
      } catch (error) {
        failures.push(`${relativePath}: Google Fonts request failed: ${error.name}`);
      } finally {
        clearTimeout(timeout);
      }
    }

    expect(failures).toEqual([]);
  });

  test('built pages and llms.txt never apply iOS USD prices generically to Google Play', () => {
    const htmlFiles = listFiles(dist, (filePath) => filePath.endsWith('.html'));
    for (const filePath of htmlFiles) {
      const rel = path.relative(dist, filePath);
      const html = fs.readFileSync(filePath, 'utf8');
      expect(html, `${rel} must not use generic merged GBP/USD price`).not.toMatch(/£4\.99\s*\/\s*\$4\.99|£34\.99\s*\/\s*\$34\.99/);
      if (html.includes('$4.99') || html.includes('$34.99')) {
        expect(html, `${rel} mentions iOS USD without App Store only label`).toContain('App Store only');
        expect(html, `${rel} mentions iOS USD without Google Play US monthly price`).toContain('$5.49');
        expect(html, `${rel} mentions iOS USD without Google Play US yearly price`).toContain('$37.99');
      }
      if (html.includes('data-sample-ended') && html.includes('data-ended-free="false"')) {
        expect(html, `${rel} Premium sample end card should include store-specific US price context`).toContain(PRICE_US_NOTE);
      }
    }
    for (const rel of ['index.html', 'download/index.html', 'christian-sleep-app-comparison/index.html']) {
      const html = fs.readFileSync(path.join(dist, rel), 'utf8');
      expect(html, rel).toContain(PRICE_TEXT);
    }
    const llms = fs.readFileSync(path.join(dist, 'llms.txt'), 'utf8');
    expect(llms).toContain(PRICE_TEXT);
    expect(llms).not.toMatch(/£4\.99\s*\/\s*\$4\.99|£34\.99\s*\/\s*\$34\.99/);
  });
});
