// Expected Google Play links, written out independently of src/lib/appstore.ts
// so the tests catch a change to the helper's output.
export const PLAY_LISTING = 'https://play.google.com/store/apps/details?id=uk.biblebedtime';

export const FAMILY_BY_ROUTE = {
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

export function familyFor(route) {
  const clean = route.replace(/index\.html$/, '').replace(/\?.*$/, '');
  if (FAMILY_BY_ROUTE[clean]) return FAMILY_BY_ROUTE[clean];
  if (clean.startsWith('/stories/')) return 'site_stories';
  return 'site_other';
}

export function playUrl(family, placement) {
  return `${PLAY_LISTING}&referrer=utm_source%3Dbiblebedtime.uk%26utm_medium%3Dreferral%26utm_campaign%3D${family}%26utm_content%3D${placement}&utm_source=biblebedtime.uk&utm_campaign=${family}`;
}

export const playUrlFor = (route, placement) => playUrl(familyFor(route), placement);

// Strictly parse a tagged Play link; returns null if anything is off.
export function parsePlay(href) {
  let url;
  try { url = new URL(href); } catch { return null; }
  if (url.origin + url.pathname !== 'https://play.google.com/store/apps/details') return null;
  const keys = [...url.searchParams.keys()];
  if (keys.join() !== 'id,referrer,utm_source,utm_campaign') return null;
  const ref = new URLSearchParams(url.searchParams.get('referrer'));
  if ([...ref.keys()].join() !== 'utm_source,utm_medium,utm_campaign,utm_content') return null;
  const family = ref.get('utm_campaign');
  const placement = ref.get('utm_content');
  if (url.searchParams.get('id') !== 'uk.biblebedtime'
    || url.searchParams.get('utm_source') !== 'biblebedtime.uk'
    || ref.get('utm_source') !== 'biblebedtime.uk'
    || ref.get('utm_medium') !== 'referral'
    || url.searchParams.get('utm_campaign') !== family
    || !/^[a-z0-9_]{1,40}$/.test(family) || !/^[a-z0-9_]{1,40}$/.test(placement)
    || href !== playUrl(family, placement)) return null;
  return { family, placement };
}

// Apple campaign families: every English App Store link carries the family of
// the page it is on (QR scans: the page the code was printed on), written out
// independently of src/lib/appstore.ts.
export const APPLE_FAMILIES = ['site_prayers', 'site_sleep_stories', 'site_psalms_verses', 'site_kids', 'site_stories', 'site_home', 'site_download'];
export const APPLE_FAMILY_BY_PLAY = {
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
export const appleFamilyFor = (route) => APPLE_FAMILY_BY_PLAY[familyFor(route)];
export const PPID = {
  psalms: 'fe89002d-946b-4bc9-b981-d5663935c1bf',
  adults: '1d9bac35-aca3-441c-9731-674d291d9b08',
  families: '722af402-73d0-48d1-be7f-f50c50aef4bf',
  daily: 'cd4c6bd7-c68c-4dcf-9ae9-35d0a3556df6',
};
export function appleUrl(family, ppid) {
  return `https://apps.apple.com/app/apple-store/id6773492861?pt=128800181&ct=${family}${ppid ? `&ppid=${ppid}` : ''}&mt=8`;
}
// The custom product page each route's header opens (story pages: their story's).
export const HEADER_PPID_BY_ROUTE = {
  '/bedtime-prayers-for-adults/': PPID.adults,
  '/psalms-for-sleep/': PPID.psalms,
  '/bible-sleep-stories/': PPID.adults,
  '/bible-verses-for-sleep/': PPID.daily,
  '/bible-bedtime-stories-for-kids/': PPID.families,
  '/christian-sleep-app-comparison/': PPID.adults,
  '/stories/': PPID.families,
};
export const headerAppleUrlFor = (route) => appleUrl(appleFamilyFor(route), HEADER_PPID_BY_ROUTE[route.replace(/\?.*$/, '')]);
export const appleCt = (href) => new URL(href).searchParams.get('ct');
