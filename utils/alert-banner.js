import { getMetadata, loadCSS } from '../scripts/aem.js';
import { createElement } from './dom.js';

const STORAGE_PREFIX = 'alert-banner-dismissed:';

const isDismissed = (key) => {
  try {
    return sessionStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
};

const remember = (key) => {
  try {
    sessionStorage.setItem(key, 'true');
  } catch { /* storage unavailable; dismissal lasts for this page view only */ }
};

/**
 * Renders a dismissable alert banner above the header when the page has
 * `alert-banner` metadata pointing to a fragment path (e.g. /fragments/alert-banner).
 * Dismissal is remembered per fragment for the browser session.
 */
export default async function decorateAlertBanner(doc) {
  const path = getMetadata('alert-banner').trim();
  if (!path.startsWith('/') || path.startsWith('//')) return;

  const key = `${STORAGE_PREFIX}${path}`;
  if (isDismissed(key)) return;

  loadCSS(`${window.hlx.codeBasePath}/styles/alert-banner.css`);
  document.head.append(createElement('link', {
    rel: 'preload',
    as: 'fetch',
    href: `${path}.plain.html`,
    crossorigin: 'anonymous',
  }));

  // the empty shell holds the banner's space until the fragment arrives
  const banner = createElement('aside', { class: ['alert-banner', 'alert-banner-loading'] });
  doc.body.prepend(banner);

  try {
    // eslint-disable-next-line import/no-cycle
    const { loadFragment } = await import('../blocks/fragment/fragment.js');
    const fragment = await loadFragment(path);
    if (!fragment || !fragment.textContent.trim()) {
      banner.remove();
      return;
    }

    const content = createElement('div', { class: 'alert-banner-content' });
    content.append(...[...fragment.children].flatMap((section) => [...section.childNodes]));

    const close = createElement('button', {
      type: 'button',
      class: 'alert-banner-close',
      'aria-label': 'Dismiss alert',
    });
    close.addEventListener('click', () => {
      remember(key);
      banner.remove();
    });

    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', 'Alert');
    banner.append(content, close);
    banner.classList.remove('alert-banner-loading');
  } catch (error) {
    banner.remove();
    // eslint-disable-next-line no-console
    console.error('Alert banner failed', error);
  }
}
