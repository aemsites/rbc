import { createElement } from '../utils/dom.js';
import fetchLocalPlaceholders from '../utils/placeholders.js';

export default async function decorateConsentBanner() {
  const banner = document.querySelector('#onetrust-banner-sdk.otFlat.bottom');
  const policy = banner?.querySelector('#onetrust-policy');
  if (!policy || policy.querySelector('.ot-policy-scroll-hint')) return;

  const placeholders = await fetchLocalPlaceholders();
  if (!policy.isConnected || policy.querySelector('.ot-policy-scroll-hint')) return;
  const french = (policy.closest('[lang]')?.getAttribute('lang') || '').toLowerCase().startsWith('fr');
  const fallback = french ? 'Faites défiler pour en savoir plus' : 'Scroll to read more';
  policy.append(createElement(
    'span',
    { class: 'ot-policy-scroll-hint' },
    placeholders.cookieNoticeScrollHint || fallback,
  ));
}
