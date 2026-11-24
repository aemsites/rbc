import { createElement } from './dom.js';
import fetchLocalPlaceholders from './placeholders.js';

const STORAGE_PREFIX = 'dismissed:';

const keyOf = (section) => section.dataset.pznApplied
  || section.querySelector('a[href]')?.getAttribute('href')
  || section.textContent.trim().slice(0, 80);

const isDismissed = (key) => {
  try {
    return sessionStorage.getItem(STORAGE_PREFIX + key) === 'true';
  } catch {
    return false;
  }
};

const remember = (key) => {
  try {
    sessionStorage.setItem(STORAGE_PREFIX + key, 'true');
  } catch { /* storage unavailable; the dismissal lasts for this page view */ }
};

/**
 * Gives each `dismissible` section a close button that hides it for the browser session.
 * Closing pushes `pzn_dismiss` so analytics and Conductrics can react.
 * @param {Element} main
 */
export default function decorateDismissible(main) {
  main.querySelectorAll(':scope > .section.dismissible').forEach((section) => {
    const key = keyOf(section);
    if (isDismissed(key)) {
      section.remove();
      return;
    }
    const close = createElement('button', { type: 'button', class: 'section-dismiss', 'aria-label': 'Close' });
    fetchLocalPlaceholders().then((ph) => { if (ph.close) close.setAttribute('aria-label', ph.close); });
    close.addEventListener('click', () => {
      remember(key);
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: 'pzn_dismiss', pznFragment: key });
      section.remove();
    });
    section.append(close);
  });
}
