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
