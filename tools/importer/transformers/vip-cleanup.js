/* eslint-disable */
/* global WebImporter */
/**
 * Shared cleanup for the VIP bank-account pages (calculator, student offers, legal, offer landing).
 *
 * beforeTransform: keep only the authorable content (#dvl-wpr > main), drop site chrome, screen-reader
 *   duplicates, scripts and tracking attributes.
 * afterTransform: map legacy links to /ca/{en,fr}/personal/... paths (only when the page exists on the
 *   Edge Delivery site, otherwise the live rbcroyalbank.com URL is kept), make images absolute, drop
 *   empty paragraphs, and build the page Metadata block.
 */
import SITE_PATHS from '../vip-site-paths.js';

const ORIGIN = 'https://www.rbcroyalbank.com';
const KNOWN = new Set(SITE_PATHS);

// Legacy page -> Edge Delivery path, and its other-language page (from the VIP URL list).
export const PAGES = [
  ['/bank-accounts/savings-accounts/emergency-fund-calculator.html', '/ca/en/personal/bank-accounts/savings-accounts/emergency-fund-calculator', '/fr/comptes-bancaires/comptes-depargne/calculatrice-de-fonds-durgence.html'],
  ['/fr/comptes-bancaires/comptes-depargne/calculatrice-de-fonds-durgence.html', '/ca/fr/personal/comptes-bancaires/comptes-depargne/calculatrice-de-fonds-durgence', '/bank-accounts/savings-accounts/emergency-fund-calculator.html'],
  ['/bank-accounts/students/offers/index.html', '/ca/en/personal/bank-accounts/students/offers', '/fr/comptes-bancaires/etudiants/offres/index.html'],
  ['/fr/comptes-bancaires/etudiants/offres/index.html', '/ca/fr/personal/comptes-bancaires/etudiants/offres', '/bank-accounts/students/offers/index.html'],
  ['/bank-accounts/students/offers/index-b.html', '/ca/en/personal/bank-accounts/students/offers-b', '/fr/comptes-bancaires/etudiants/offres/index-b.html'],
  ['/fr/comptes-bancaires/etudiants/offres/index-b.html', '/ca/fr/personal/comptes-bancaires/etudiants/offres-b', '/bank-accounts/students/offers/index-b.html'],
  ['/bank-accounts/students/offers/mobile-prospect-lobby.html', '/ca/en/personal/bank-accounts/students/offers/mobile-prospect-lobby', '/fr/comptes-bancaires/etudiants/offres/mobile-prospect-lobby.html'],
  ['/fr/comptes-bancaires/etudiants/offres/mobile-prospect-lobby.html', '/ca/fr/personal/comptes-bancaires/etudiants/offres/mobile-prospect-lobby', '/bank-accounts/students/offers/mobile-prospect-lobby.html'],
  ['/bank-accounts/students/offers/terms-and-conditions.html', '/ca/en/personal/bank-accounts/students/offers/terms-and-conditions', '/fr/comptes-bancaires/etudiants/offres/termes-et-conditions.html'],
  ['/fr/comptes-bancaires/etudiants/offres/termes-et-conditions.html', '/ca/fr/personal/comptes-bancaires/etudiants/offres/termes-et-conditions', '/bank-accounts/students/offers/terms-and-conditions.html'],
  ['/bank-accounts/chequing-accounts-offers-mobile-prospect-lobby.html', '/ca/en/personal/bank-accounts/chequing-accounts-offers-mobile-prospect-lobby', '/fr/comptes-bancaires/offres-comptes-cheques-lobby-prospects-mobile.html'],
  ['/fr/comptes-bancaires/offres-comptes-cheques-lobby-prospects-mobile.html', '/ca/fr/personal/comptes-bancaires/offres-comptes-cheques-lobby-prospects-mobile', '/bank-accounts/chequing-accounts-offers-mobile-prospect-lobby.html'],
  ['/bank-accounts/chequing-accounts/find-chequing-account.html', '/ca/en/personal/bank-accounts/chequing-accounts/find-chequing-account', '/fr/comptes-bancaires/comptes-de-cheques/trouver-un-compte-cheques.html'],
  ['/fr/comptes-bancaires/comptes-de-cheques/trouver-un-compte-cheques.html', '/ca/fr/personal/comptes-bancaires/comptes-de-cheques/trouver-un-compte-cheques', '/bank-accounts/chequing-accounts/find-chequing-account.html'],
  ['/bank-accounts/bank-account-credit-card-offers-canada.html', '/ca/en/personal/bank-accounts/bank-account-credit-card-offers-canada', '/fr/comptes-bancaires/offres-carte-compte-bancaire-canada.html'],
  ['/fr/comptes-bancaires/offres-carte-compte-bancaire-canada.html', '/ca/fr/personal/comptes-bancaires/offres-carte-compte-bancaire-canada', '/bank-accounts/bank-account-credit-card-offers-canada.html'],
  ['/bank-accounts/index.html', '/ca/en/personal/bank-accounts', '/fr/comptes-bancaires/index.html'],
  ['/fr/comptes-bancaires/index.html', '/ca/fr/personal/comptes-bancaires', '/bank-accounts/index.html'],
  ['/bank-accounts/chequing-accounts/index.html', '/ca/en/personal/bank-accounts/chequing-accounts', '/fr/comptes-bancaires/comptes-de-cheques/index.html'],
  ['/fr/comptes-bancaires/comptes-de-cheques/index.html', '/ca/fr/personal/comptes-bancaires/comptes-de-cheques', '/bank-accounts/chequing-accounts/index.html'],
  ['/bank-accounts/new-bank-accounts-offers-canada.html', '/ca/en/personal/bank-accounts/new-bank-accounts-offers-canada', '/fr/comptes-bancaires/nouvelle-offre-comptes-bancaires-canada.html'],
  ['/fr/comptes-bancaires/nouvelle-offre-comptes-bancaires-canada.html', '/ca/fr/personal/comptes-bancaires/nouvelle-offre-comptes-bancaires-canada', '/bank-accounts/new-bank-accounts-offers-canada.html'],
  ['/bank-accounts/day-to-day-account-offer-mobile-prospect-lobby.html', '/ca/en/personal/bank-accounts/day-to-day-account-offer-mobile-prospect-lobby', null],
];
// Edge Delivery rejects SVGs over 40KB: use the raster copies already in DA media; null drops the image.
const OVERSIZED_SVGS = {
  '/dvl/v1.0/assets/images/misc/digital-banking-seal-en.svg': 'https://content.da.live/usman-khalid/rbc/media/digital-banking-seal-en.png',
  '/dvl/v1.0/assets/images/misc/digital-banking-seal-fr.svg': 'https://content.da.live/usman-khalid/rbc/media/digital-banking-seal-fr.png',
  '/bank-accounts/_assets-custom/bank-accounts/img/logo-marquee/logo-saveonfoods.svg': null,
};

const PAGE_BY_LEGACY = new Map(PAGES.map(([legacy, path, alt]) => [legacy, { path, alt }]));

const PREFIXES = [
  [/^\/bank-accounts(?=\/|$)/, '/ca/en/personal/bank-accounts'],
  [/^\/fr\/comptes-bancaires(?=\/|$)/, '/ca/fr/personal/comptes-bancaires'],
  [/^\/new-to-canada(?=\/|$)/, '/ca/en/personal/new-to-canada'],
  [/^\/nouveaux-arrivants(?=\/|$)/, '/ca/fr/personal/nouveaux-arrivants'],
];

/** Edge Delivery path for a legacy rbcroyalbank.com path, or null when the page isn't on the site. */
export function sitePath(legacyPath) {
  const page = PAGE_BY_LEGACY.get(legacyPath)
    || PAGE_BY_LEGACY.get(legacyPath.replace(/\/$/, '/index.html'));
  if (page) return page.path;
  let path = legacyPath.replace(/\.html?$/, '').replace(/\/index$/, '').replace(/\/$/, '');
  const rule = PREFIXES.find(([re]) => re.test(path));
  if (!rule) return null;
  path = path.replace(rule[0], rule[1]);
  return KNOWN.has(path) ? path : null;
}

/** Link target for an href found on a legacy page. */
export function mapHref(href) {
  if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href)) return href;
  let url;
  try {
    url = new URL(href, ORIGIN);
  } catch (e) {
    return href;
  }
  if (!/^(www\.)?rbcroyalbank\.com$/i.test(url.hostname)) return url.href;
  const path = sitePath(url.pathname);
  if (path) return `${path}${url.search}${url.hash}`;
  return `${ORIGIN}${url.pathname}${url.search}${url.hash}`;
}

/** The page this payload imports: its Edge Delivery path, language and other-language page. */
export function pageInfo(payload) {
  const source = payload?.params?.originalURL || payload?.url || ORIGIN;
  const legacy = new URL(source, ORIGIN).pathname;
  const page = PAGE_BY_LEGACY.get(legacy);
  const french = /^\/fr\//.test(legacy);
  const path = page ? page.path : (sitePath(legacy) || legacy.replace(/\.html?$/, '').replace(/\/index$/, ''));
  const altPath = page?.alt ? PAGE_BY_LEGACY.get(page.alt)?.path : null;
  return { legacy, path, french, altPath };
}

const CHROME = [
  'script', 'style', 'noscript', 'iframe', 'link', 'template',
  '#nav-header', '.master-header', '#side-menu-id', '.side-menu', '.primary-nav', '.secondary-nav',
  '[class*="mega-nav"]', '#sticky-wrapper', '#skip-nav', 'footer', '.main-footer',
  '#onetrust-consent-sdk', '.optanon-alert-box-wrapper', '.offscreen', '.sr-only',
];

function stripAttributes(element) {
  element.querySelectorAll('*').forEach((el) => {
    [...el.attributes].forEach((attr) => {
      if (/^(data-dig-|data-analytics|data-track|onclick$|style$)/i.test(attr.name)) el.removeAttribute(attr.name);
    });
  });
}

function cleanTitle(raw) {
  return (raw || '').replace(/\s*\|\s*RBC.*$/i, '').replace(/\s+/g, ' ').trim();
}

function meta(doc, selector) {
  return doc.querySelector(selector)?.getAttribute('content')?.trim() || '';
}

function buildMetadata(element, doc, payload) {
  const { french, altPath } = pageInfo(payload);
  const cells = {};
  const title = cleanTitle(meta(doc, 'meta[property="og:title"]') || doc.title);
  if (title) cells.title = title;
  const description = meta(doc, 'meta[name="description"]');
  if (description) cells.description = description;
  const keywords = meta(doc, 'meta[name="keywords"]');
  if (keywords) cells.keywords = keywords;
  if (french) cells.lang = 'fr-CA';
  if (altPath) cells[french ? 'hreflang:en-CA' : 'hreflang:fr-CA'] = `${ORIGIN}${altPath}`;
  const stash = doc.querySelector('meta[name="excat-json-ld"]');
  if (stash) {
    const graph = JSON.parse(stash.getAttribute('content')).map((s) => {
      try { return JSON.parse(s); } catch (e) { return null; }
    }).filter(Boolean);
    if (graph.length) cells['json-ld'] = JSON.stringify(graph.length === 1 ? graph[0] : graph);
  }
  Object.assign(cells, payload?.params?.metadata || {});
  const block = WebImporter.Blocks.createBlock(doc, { name: 'Metadata', cells });
  element.append(block);
  doc.head.querySelectorAll('title, meta[name="description"], meta[property^="og:"], meta[name^="twitter:"]').forEach((m) => m.remove());
}

export default function transform(hookName, element, payload) {
  const doc = element.ownerDocument;
  if (hookName === 'beforeTransform') {
    const main = doc.querySelector('#dvl-wpr > main') || doc.querySelector('main');
    if (main && main !== element) element.replaceChildren(...main.childNodes);
    // the live page's sticky script wraps the title bar and in-page bars too; keep their content
    element.querySelectorAll('#sticky-wrapper, .sticky-wrapper').forEach((wrapper) => {
      if (wrapper.querySelector('nav.in-page-links, .anchor-bar2, aside.sticky-nav__custom')) {
        wrapper.replaceWith(...wrapper.childNodes);
        return;
      }
      const h1 = wrapper.querySelector('h1');
      if (h1) wrapper.replaceWith(h1);
    });
    WebImporter.DOMUtils.remove(element, CHROME);
    element.querySelectorAll('br.mobile-only, br.desktop-only').forEach((br) => br.replaceWith(doc.createTextNode(' ')));
    stripAttributes(element);
    return;
  }
  if (hookName === 'afterTransform') {
    // legal markers are authored as plain superscripts; the site links them to the page's disclaimers
    element.querySelectorAll('sup a').forEach((a) => {
      const href = a.getAttribute('href') || '';
      if (!href || /^(#|javascript:)/i.test(href)) a.replaceWith(...a.childNodes);
    });
    element.querySelectorAll('sup sup').forEach((s) => s.replaceWith(...s.childNodes));
    element.querySelectorAll('a[href]').forEach((a) => a.setAttribute('href', mapHref(a.getAttribute('href'))));
    element.querySelectorAll('img[src]').forEach((img) => {
      const path = img.getAttribute('src').replace(/^https?:\/\/www\.rbcroyalbank\.com/, '');
      if (path in OVERSIZED_SVGS) {
        if (OVERSIZED_SVGS[path]) img.setAttribute('src', OVERSIZED_SVGS[path]);
        else {
          const row = img.closest('table tr');
          if (row && row.textContent.trim() === '' && row.querySelectorAll('img').length === 1) row.remove();
          else img.remove();
          return;
        }
      }
      const src = img.getAttribute('src');
      if (src.startsWith('/') && !src.startsWith('//')) img.setAttribute('src', `${ORIGIN}${src}`);
    });
    element.querySelectorAll('sup').forEach((sup) => { if (!sup.textContent.trim()) sup.remove(); });
    element.querySelectorAll('p').forEach((p) => {
      if (!p.textContent.trim() && !p.querySelector('img, picture, video, a')) p.remove();
    });
    buildMetadata(element, doc, payload);
  }
}
