import { APP_STORE_LISTING } from './appstore';
import { isFree, stories } from './stories';

// Shared facts for structured data, /llms.txt and the pages that state them.
// Every value here is shown on the site itself or on the App Store listing
// (id6773492861).
export const SITE = {
  name: 'Bible Bedtimes',
  appName: 'Bible Bedtimes',
  // The site's earlier name and its domain, so both point to the app.
  alternateName: ['Bible Bedtime', 'biblebedtime.uk'],
  url: 'https://biblebedtime.uk/',
  logo: 'https://biblebedtime.uk/assets/bible-bedtimes-mark-20261127.png',
  // The contact route the Support, Privacy and Terms pages give.
  tiktok: 'https://www.tiktok.com/@biblebedtimestories22',
  appStore: APP_STORE_LISTING,
};

// Premium prices as set in App Store Connect. Apple shows the local price,
// which can differ outside the UK and US, before anyone subscribes.
export const PREMIUM = {
  monthly: { GBP: '4.99', USD: '4.99' },
  yearly: { GBP: '34.99', USD: '34.99' },
};
const NUMBER_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const freeStoryCount = stories.filter(isFree).length;
const freeStoriesLead = freeStoryCount === 1
  ? 'One story stays free'
  : `${NUMBER_WORDS[freeStoryCount] ?? String(freeStoryCount)} stories stay free`;

export const PRICE_TEXT = `£${PREMIUM.monthly.GBP} / $${PREMIUM.monthly.USD} a month or £${PREMIUM.yearly.GBP} / $${PREMIUM.yearly.USD} a year`;
// Plain ASCII hyphen for machine-readable outputs (JSON-LD and /llms.txt).
export const TRIAL_TEXT_PLAIN = '14-day free trial';
// Non-breaking hyphen (U+2011) keeps "14-day" on one line on narrow screens.
export const TRIAL_TEXT = '14\u2011day free trial';
export const TRIAL_TERMS = `a ${TRIAL_TEXT} for eligible new subscribers, then £${PREMIUM.monthly.GBP} a month or £${PREMIUM.yearly.GBP} a year unless you cancel.`;
export const TRIAL_NOTE = `${freeStoriesLead}. Premium has ${TRIAL_TERMS}`;

// Pre-launch Android notice shown alongside the App Store link on desktop and
// in place of the App Store button on Android phones (no Google Play badge).
export const ANDROID_SOON_TEXT = 'On Android? Bible Bedtimes is coming soon to Google Play.';
export const ANDROID_IOS_LINK_TEXT = 'Available now on iPhone and iPad';

// A much larger app has a near-identical name; say plainly that it is a different one.
export const NAME_NOTE = `${SITE.appName} is a different app from ‘Bedtime Bible’.`;

export const abs = (path: string) => new URL(path, SITE.url).href;

export const ORGANIZATION_ID = `${SITE.url}#organization`;
export const WEBSITE_ID = `${SITE.url}#website`;

export const organization = {
  '@type': 'Organization',
  '@id': ORGANIZATION_ID,
  name: SITE.name,
  alternateName: SITE.alternateName,
  url: SITE.url,
  logo: { '@type': 'ImageObject', url: SITE.logo },
  sameAs: [SITE.tiktok, SITE.appStore],
  contactPoint: {
    '@type': 'ContactPoint',
    contactType: 'customer support',
    url: abs('/support/'),
  },
};
