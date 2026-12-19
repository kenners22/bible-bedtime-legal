// App Store campaign links and Google Play listing URL.
// The Apple provider token (pt) is the account's own, generated in
// App Store Connect → Analytics → Acquisition → Campaigns (first used
// 2026-07-28 for p1_ig_goldenv1). The campaign token (ct) is free text:
// each placement gets its own so App Store Connect → Analytics → Sources →
// Campaigns shows which part of the site drove a download. Keep ct values
// ≤ 30 characters (App Store Connect's limit), lowercase, prefixed "site_".
// Links use Apple's own generated format (apps.apple.com/app/apple-store/id…,
// no storefront) so attribution matches exactly and visitors land in their
// own country's store.
export const APP_STORE_LISTING = 'https://apps.apple.com/gb/app/bible-bedtimes/id6773492861';
export const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=uk.biblebedtime';
export const DOWNLOAD_CHOOSER_URL = 'https://biblebedtime.uk/download/';
const CAMPAIGN_BASE = 'https://apps.apple.com/app/apple-store/id6773492861';
const PROVIDER_TOKEN = '128800181';

// Custom product pages (App Store Connect → Custom Product Pages): the same
// app page with screenshots and promotional text chosen for one kind of
// search. ppid picks the page; App Store Connect reports each page's views and
// downloads, and the campaign token still says which part of the site sent them.
export const PRODUCT_PAGES = {
  psalms: 'fe89002d-946b-4bc9-b981-d5663935c1bf',
  adults: '1d9bac35-aca3-441c-9731-674d291d9b08',
  families: '722af402-73d0-48d1-be7f-f50c50aef4bf',
  daily: 'cd4c6bd7-c68c-4dcf-9ae9-35d0a3556df6',
} as const;
export type ProductPage = keyof typeof PRODUCT_PAGES;

// Guide pages and the stories index, by campaign token.
const CAMPAIGN_PAGES: Record<string, ProductPage> = {
  site_guide_psalms_sleep: 'psalms',
  site_guide_sleep_stories: 'adults',
  site_guide_prayers: 'adults',
  site_guide_verses_sleep: 'daily',
  site_stories_index: 'families',
  site_compare: 'adults',
  site_kids: 'families',
};

const HERO_ACTION_CAMPAIGNS = [
  'site_guide_psalms_sleep',
  'site_guide_sleep_stories',
  'site_guide_prayers',
  'site_guide_verses_sleep',
] as const;

export function campaignPage(campaign: string): ProductPage | undefined {
  return CAMPAIGN_PAGES[campaign];
}

export function appStoreLink(campaign: string, page?: ProductPage): string {
  if (campaign.length > 30) {
    throw new Error(`App Store campaign token exceeds 30 characters: ${campaign} (${campaign.length})`);
  }
  const ppid = PRODUCT_PAGES[page ?? CAMPAIGN_PAGES[campaign]];
  return `${CAMPAIGN_BASE}?pt=${PROVIDER_TOKEN}&ct=${encodeURIComponent(campaign)}${ppid ? `&ppid=${ppid}` : ''}&mt=8`;
}

// Allowlist of QR campaign tokens routed through /download/?ct= so desktop
// scans serve both iOS and Android while preserving each placement's exact
// App Store campaign token and custom product page (ppid).
export const QR_APPLE_LINKS: Record<string, string> = Object.fromEntries([
  ['site_home_hero_qr', appStoreLink('site_home_hero_qr')],
  ['site_download_qr', appStoreLink('site_download_qr')],
  ...Object.entries(CAMPAIGN_PAGES).map(([base, page]) => [`${base}_qr`, appStoreLink(`${base}_qr`, page)]),
  ...HERO_ACTION_CAMPAIGNS.map((base) => [`${base}_t_qr`, appStoreLink(`${base}_t_qr`, CAMPAIGN_PAGES[base])]),
]);

export function downloadQrLink(qrCampaign: string): string {
  if (!Object.prototype.hasOwnProperty.call(QR_APPLE_LINKS, qrCampaign)) {
    throw new Error(`Unknown QR campaign token: ${qrCampaign}`);
  }
  return `${DOWNLOAD_CHOOSER_URL}?ct=${encodeURIComponent(qrCampaign)}`;
}

// Google Play attribution for English store links.
// The canonical listing (GOOGLE_PLAY_URL) stays plain for structured data,
// /llms.txt and sameAs; only the visible store buttons carry campaign tags.
// - utm_campaign: the page family the visitor came from (few, stable values,
//   so Play Console's small numbers stay readable). Each top guide is its
//   own family; home, download and story pages are grouped.
// - utm_content: the placement, the same token as that button's Apple ct
//   where one exists, so App Store Connect and Play Console line up.
// - referrer: the URL-encoded UTM set Google Play passes to the Install
//   Referrer API. The top-level utm_source and utm_campaign are what Play
//   Console's store listing acquisition report reads.
// Values are fixed at build time from allowlisted tokens; nothing from the
// visitor's own address or query is ever copied in.
export const PLAY_PACKAGE = 'uk.biblebedtime';
export const PLAY_UTM_SOURCE = 'biblebedtime.uk';
export const PLAY_UTM_MEDIUM = 'referral';
export const PLAY_LINK_PREFIX = `${GOOGLE_PLAY_URL}&referrer=`;

export const PAGE_FAMILIES = [
  'site_home',
  'site_download',
  'site_stories',
  'site_guide_prayers',
  'site_guide_psalms_sleep',
  'site_guide_sleep_stories',
  'site_guide_verses_sleep',
  'site_kids',
  'site_compare',
  'site_daily',
  'site_other',
] as const;
export type PageFamily = (typeof PAGE_FAMILIES)[number];

const FAMILY_BY_PATH: Record<string, PageFamily> = {
  '/': 'site_home',
  '/download/': 'site_download',
  '/stories/': 'site_stories',
  '/bible-stories/': 'site_stories',
  '/bedtime-prayers-for-adults/': 'site_guide_prayers',
  '/psalms-for-sleep/': 'site_guide_psalms_sleep',
  '/bible-sleep-stories/': 'site_guide_sleep_stories',
  '/bible-verses-for-sleep/': 'site_guide_verses_sleep',
  '/bible-bedtime-stories-for-kids/': 'site_kids',
  '/christian-sleep-app-comparison/': 'site_compare',
  '/daily-scriptures/': 'site_daily',
  '/devotionals/': 'site_daily',
};

/** The page family for a site path (build time, from Astro.url.pathname). */
export function pageFamily(pathname: string): PageFamily {
  const path = `/${pathname.replace(/index\.html$/, '').replace(/^\/+|\/+$/g, '')}/`.replace(/^\/\/$/, '/');
  if (FAMILY_BY_PATH[path]) return FAMILY_BY_PATH[path];
  if (path.startsWith('/stories/')) return 'site_stories';
  return 'site_other';
}

const TOKEN = /^[a-z0-9_]{1,40}$/;

/** Google Play listing link tagged with the page family and placement. */
export function playStoreLink(placement: string, family: PageFamily): string {
  if (!TOKEN.test(placement)) throw new Error(`Invalid Play placement token: ${placement}`);
  if (!(PAGE_FAMILIES as readonly string[]).includes(family)) throw new Error(`Unknown Play page family: ${family}`);
  const referrer = [
    ['utm_source', PLAY_UTM_SOURCE],
    ['utm_medium', PLAY_UTM_MEDIUM],
    ['utm_campaign', family],
    ['utm_content', placement],
  ].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  return `${PLAY_LINK_PREFIX}${encodeURIComponent(referrer)}&utm_source=${encodeURIComponent(PLAY_UTM_SOURCE)}&utm_campaign=${encodeURIComponent(family)}`;
}

/** Play link paired with an App Store campaign link: same placement token as its ct. */
export function playLinkForApple(appleUrl: string, family: PageFamily): string {
  const ct = new URL(appleUrl).searchParams.get('ct');
  if (!ct) throw new Error(`App Store link has no campaign token: ${appleUrl}`);
  return playStoreLink(ct, family);
}

// Where each QR token is printed, so a scan that lands on /download/?ct=
// still credits the page the code was on.
const QR_FAMILY_BY_BASE: Record<string, PageFamily> = {
  site_home_hero: 'site_home',
  site_download: 'site_download',
  site_stories_index: 'site_stories',
  site_guide_psalms_sleep: 'site_guide_psalms_sleep',
  site_guide_sleep_stories: 'site_guide_sleep_stories',
  site_guide_prayers: 'site_guide_prayers',
  site_guide_verses_sleep: 'site_guide_verses_sleep',
  site_compare: 'site_compare',
  site_kids: 'site_kids',
};

export function qrFamily(qrCampaign: string): PageFamily {
  const base = qrCampaign.replace(/(_t)?_qr$/, '');
  const family = Object.prototype.hasOwnProperty.call(QR_FAMILY_BY_BASE, base) ? QR_FAMILY_BY_BASE[base] : undefined;
  if (!family || !Object.prototype.hasOwnProperty.call(QR_APPLE_LINKS, qrCampaign)) {
    throw new Error(`Unknown QR campaign token: ${qrCampaign}`);
  }
  return family;
}

// Same allowlist as QR_APPLE_LINKS, for the Google Play choices on /download/.
// Built from the placement links (before the Apple family step below), so
// every Play utm_content stays the exact placement token.
export const QR_PLAY_LINKS: Record<string, string> = Object.fromEntries(
  Object.keys(QR_APPLE_LINKS).map((ct) => [ct, playStoreLink(ct, qrFamily(ct))]),
);

// ── Apple campaign families ────────────────────────────────────────────────
// App Store Connect hides campaign rows below its privacy threshold, and the
// site's ~108 placement tokens split a small number of downloads too finely.
// So every App Store link a visitor can open carries one of seven reader-intent
// families as its ct, chosen by the page it sits on (the header, the store
// chooser, sample end cards and QR scans included). The placement detail is
// not lost: Google Play keeps it as utm_content, and the custom product page
// (ppid) on each link is unchanged.
//
// appStoreLink() above still builds the placement link (ct = placement). That
// form is a build-time value only: StoreBadge and the few places that hand a
// link to a script pass it through appleFamilyLink() before it reaches HTML.
export const APPLE_FAMILIES = [
  'site_prayers',
  'site_sleep_stories',
  'site_psalms_verses',
  'site_kids',
  'site_stories',
  'site_home',
  'site_download',
] as const;
export type AppleFamily = (typeof APPLE_FAMILIES)[number];

const APPLE_FAMILY_BY_PAGE: Record<PageFamily, AppleFamily> = {
  site_home: 'site_home',
  site_download: 'site_download',
  site_stories: 'site_stories',
  site_guide_prayers: 'site_prayers',
  site_guide_psalms_sleep: 'site_psalms_verses',
  site_guide_sleep_stories: 'site_sleep_stories',
  site_guide_verses_sleep: 'site_psalms_verses',
  site_kids: 'site_kids',
  site_compare: 'site_sleep_stories',
  site_daily: 'site_psalms_verses',
  site_other: 'site_home',
};

/** The Apple campaign family for a Play page family (both from the page's path). */
export function appleFamily(family: PageFamily): AppleFamily {
  const apple = APPLE_FAMILY_BY_PAGE[family];
  if (!apple) throw new Error(`Unknown page family: ${family}`);
  return apple;
}

/** Rewrite a placement link's ct to its Apple family; pt, ppid and mt are kept as they are. */
export function appleFamilyLink(placementUrl: string, family: PageFamily): string {
  const url = new URL(placementUrl);
  if (`${url.origin}${url.pathname}` !== CAMPAIGN_BASE) return placementUrl;
  const ct = url.searchParams.get('ct');
  if (!ct) throw new Error(`App Store link has no campaign token: ${placementUrl}`);
  const ppid = url.searchParams.get('ppid');
  return `${CAMPAIGN_BASE}?pt=${PROVIDER_TOKEN}&ct=${appleFamily(family)}${ppid ? `&ppid=${ppid}` : ''}&mt=8`;
}

/** The placement token a placement link was built with (Play's utm_content). */
export function placementOf(placementUrl: string): string | undefined {
  return new URL(placementUrl).searchParams.get('ct') ?? undefined;
}

// The header, store picker and phone menu open the page's own custom product
// page, the same one the page's body buttons already use. Story pages pass
// their story's page (Header productPage prop); pages not listed keep the
// default App Store page, as before.
const HEADER_PAGE_BY_FAMILY: Partial<Record<PageFamily, ProductPage>> = {
  site_guide_prayers: CAMPAIGN_PAGES.site_guide_prayers,
  site_guide_psalms_sleep: CAMPAIGN_PAGES.site_guide_psalms_sleep,
  site_guide_sleep_stories: CAMPAIGN_PAGES.site_guide_sleep_stories,
  site_guide_verses_sleep: CAMPAIGN_PAGES.site_guide_verses_sleep,
  site_kids: CAMPAIGN_PAGES.site_kids,
  site_compare: CAMPAIGN_PAGES.site_compare,
};
const HEADER_PAGE_BY_PATH: Record<string, ProductPage> = {
  '/stories/': CAMPAIGN_PAGES.site_stories_index,
};

/** The custom product page the header's App Store links open on this path. */
export function headerProductPage(pathname: string): ProductPage | undefined {
  const path = `/${pathname.replace(/index\.html$/, '').replace(/^\/+|\/+$/g, '')}/`.replace(/^\/\/$/, '/');
  return HEADER_PAGE_BY_PATH[path] ?? HEADER_PAGE_BY_FAMILY[pageFamily(pathname)];
}

// QR scans that land on /download/?ct=<printed token>: the printed tokens stay
// exactly as they are (old printouts and cached pages keep working); the
// App Store choice credits the family of the page the code was printed on.
export const QR_APPLE_FAMILY_LINKS: Record<string, string> = Object.fromEntries(
  Object.entries(QR_APPLE_LINKS).map(([ct, url]) => [ct, appleFamilyLink(url, qrFamily(ct))]),
);
