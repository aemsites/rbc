import { getMetadata } from '../scripts/aem.js';

const ROOTS = {
  'en-CA': '/ca/en', 'fr-CA': '/ca/fr', 'zh-Hans': '/ca/zh-hans', 'zh-Hant': '/ca/zh-hant',
};
const IN_PATH = /^\/[a-z]+\/(?:en|fr|zh-hans|zh-hant)(?=\/|$)/;
const OWN_CHROME = ['en', 'fr'];

/**
 * The page's market and language folder, e.g. `/ca/fr`. Pages outside a market folder
 * (drafts, docs, tools) fall back to their `lang` metadata.
 * @param {string} [pathname]
 * @returns {string}
 */
export function localeRoot(pathname = window.location.pathname) {
  return pathname.match(IN_PATH)?.[0]
    || ROOTS[getMetadata('lang') || document.documentElement.lang] || ROOTS['en-CA'];
}

/**
 * The page's market folder, e.g. `/ca`, home of the sheets its languages share.
 * @param {string} [pathname]
 * @returns {string}
 */
export function marketRoot(pathname) {
  return localeRoot(pathname).replace(/\/[^/]+$/, '');
}

/**
 * Where the page's nav and footer live. Languages without their own use the market's English.
 * @param {string} [pathname]
 * @returns {string}
 */
export function chromeRoot(pathname) {
  const root = localeRoot(pathname);
  return OWN_CHROME.includes(root.split('/')[2]) ? root : `${marketRoot(pathname)}/en`;
}
