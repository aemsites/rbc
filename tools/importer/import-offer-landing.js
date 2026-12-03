/* eslint-disable */
/* global WebImporter */
// PBA offer landing pages ($600 chequing, $1,000 bundle, Day to Day + $150 and their mobile lobbies).
// Walks the source's top-level sections in order and hands each to the matching offer-kit parser.

import disclaimersLegalParser from './parsers/disclaimers-legal.js';
import {
  pageTitle, lifestyleBanner, iconStrip, productCards, qualifySteps, tileCarousel, faq, elevate, defaultContent, clean,
  productPath, bundleOffer, d2dBanner, introBand, d2dCallout, d2dSteps, stickyOffer,
} from './parsers/offer-kit.js';
import vipCleanup, { pageInfo } from './transformers/vip-cleanup.js';

const PAGE_TEMPLATE = {
  name: 'offer-landing',
  urls: [
    'https://www.rbcroyalbank.com/bank-accounts/new-bank-accounts-offers-canada.html',
    'https://www.rbcroyalbank.com/fr/comptes-bancaires/nouvelle-offre-comptes-bancaires-canada.html',
    'https://www.rbcroyalbank.com/bank-accounts/chequing-accounts-offers-mobile-prospect-lobby.html',
    'https://www.rbcroyalbank.com/fr/comptes-bancaires/offres-comptes-cheques-lobby-prospects-mobile.html',
    'https://www.rbcroyalbank.com/bank-accounts/bank-account-credit-card-offers-canada.html',
    'https://www.rbcroyalbank.com/fr/comptes-bancaires/offres-carte-compte-bancaire-canada.html',
    'https://www.rbcroyalbank.com/bank-accounts/day-to-day-account-offer-mobile-prospect-lobby.html',
  ],
  description: 'PBA offer landing page: title, lifestyle hero, awards, product cards, qualify steps, carousels, FAQ, elevate picker, legal',
};

// The product records cite the current offer's legal note as [[ipad-offer]] (kept from the iPad campaign).
const LEGAL_OVERRIDES = { '†': 'ipad-offer' };

// Tile colour words (blocks/cards/tiles.js) nearest to a computed background colour
const TILE_COLOURS = {
  maroon: [131, 20, 47], red: [238, 17, 34], purple: [98, 46, 234], teal: [36, 170, 164],
  navy: [0, 49, 104], blue: [0, 106, 195], 'light-gradient': [237, 247, 252], white: [255, 255, 255],
};

function nearestTile([r, g, b]) {
  return Object.entries(TILE_COLOURS)
    .map(([word, [x, y, z]]) => [word, (r - x) ** 2 + (g - y) ** 2 + (b - z) ** 2])
    .sort((a, c) => a[1] - c[1])[0][0];
}

const RGB = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/;
const URL_RE = /url\(["']?([^"')]+)["']?\)/;

// The cleanup drops styles, and the page's scripts hide content by account: record what the
// parsers need from the live page first (hidden account variants, CSS background art, tile colours).
function prepare(document) {
  const view = document.defaultView;
  document.querySelectorAll('.dynamic-content, .callout, .vip-content').forEach((n) => {
    if (!n.getClientRects().length) n.setAttribute('data-hidden', '');
  });
  document.querySelectorAll('#block-carousel .carousel-body > div').forEach((item) => {
    const layers = [item, ...item.querySelectorAll('*')].map((n) => view.getComputedStyle(n).backgroundImage)
      .find((b) => b && b !== 'none') || '';
    const url = (layers.match(URL_RE) || [])[1];
    if (url) item.setAttribute('data-bg', url);
    const colour = layers.replace(URL_RE, '').match(RGB);
    item.setAttribute('data-tile', colour ? nearestTile(colour.slice(1, 4).map(Number)) : 'white');
  });
  document.querySelectorAll('#partners .exclusive-offer-item, #partners .block-inner').forEach((item) => {
    for (let n = item; n && n.id !== 'partners'; n = n.parentElement) {
      const m = view.getComputedStyle(n).backgroundColor.match(RGB);
      if (m && m[4] !== '0') {
        n.setAttribute('data-tile', nearestTile(m.slice(1, 4).map(Number)));
        return;
      }
    }
  });
  document.querySelectorAll('section.banner-400').forEach((n) => {
    const url = (view.getComputedStyle(n).backgroundImage.match(URL_RE) || [])[1];
    if (url) n.setAttribute('data-bg', url);
  });
}

function classify(section) {
  const id = section.id || '';
  const cls = section.className || '';
  if (/sticky-nav__custom|anchor-bar2/.test(cls) && section.querySelector('a.btn')) return 'sticky-offer';
  if (/sticky-nav|anchor-bar|in-page-links/.test(cls) || section.tagName === 'ASIDE' || section.tagName === 'NAV') return 'skip';
  if (/banner-400/.test(cls)) return 'd2d-banner';
  if (section.querySelector('.more-benefits') || (id === 'open-an-account' && section.querySelector('.callout'))) return 'd2d-callout';
  if (/page-title/.test(cls) || (section.querySelector('h1') && !section.querySelector('h2'))) return 'title';
  if (/lifestyle-banner|hero-banner/.test(cls)) return 'hero';
  if (section.querySelector('.awards')) return 'awards';
  if (/disclaimer/.test(cls) || id === 'disclaimer') return 'legal';
  if (id === 'block-carousel') return 'carousel';
  if (id === 'partners') return 'partners';
  if (/frequently-asked|faq/i.test(`${id} ${cls}`) || section.querySelector('.accordion-panel')) return 'faq';
  if (id === 'elevate-banking' || section.querySelector('.account-selection-wpr')) return 'elevate';
  if (section.querySelector('.custom-toggle-buttons, .card-details-offer-container')) return 'bundle';
  if (section.querySelector('.block-inner .snipe, .block-inner .pill') && section.querySelector('h2')) return 'steps';
  if (section.querySelectorAll('.callout h3').length && section.querySelector('h2')
    && [...section.querySelectorAll('.callout h3')].some((h) => productPath('', false, h.textContent))) return 'products';
  if (!section.querySelector('h2') && section.querySelectorAll('.table-row img').length) return 'confidence';
  return 'default';
}

export default {
  transform: (payload) => {
    const { document, url, params } = payload;
    const main = document.body;
    const { path, french } = pageInfo(payload);
    const heroPromo = [...document.querySelectorAll('[data-select-promotion]')]
      .map((n) => n.getAttribute('data-select-promotion')).find((v) => /_hero_/.test(v));
    params.legalIds = LEGAL_OVERRIDES;
    params.metadata = { 'page-type': 'campaign' };
    // mobile prospect lobbies show no site header, like the lobby pages already on the site
    if (/mobile-prospect-lobby|lobby-prospects-mobile/.test(params.originalURL || '')) params.metadata.header = 'none';
    prepare(document);

    vipCleanup('beforeTransform', main, payload);

    const ctx = { document, url, params, french };
    const sections = [];
    const used = [];
    let sticky = null;
    const top = [...main.children].flatMap((c) => (c.tagName === 'DIV' && !c.id && !c.className && c.querySelector('section') ? [...c.children] : [c]));
    top.forEach((section) => {
      if (!clean(section.textContent) && !section.querySelector('img')) return;
      const kind = classify(section);
      used.push(kind);
      let out;
      switch (kind) {
        case 'skip': return;
        case 'sticky-offer': sticky = stickyOffer(section, ctx); return;
        case 'title': out = pageTitle(section, ctx); break;
        case 'hero': out = lifestyleBanner(section, { ...ctx, promo: heroPromo ? `${heroPromo}:accounts_promo_1` : null }); break;
        case 'awards': out = iconStrip(section, ctx); break;
        case 'confidence': out = iconStrip(section, { ...ctx, background: '#fafafa' }); break;
        case 'products': out = productCards(section, ctx); break;
        case 'steps': out = qualifySteps(section, ctx); break;
        case 'bundle': out = bundleOffer(section, ctx); break;
        case 'd2d-banner': sections.push(...d2dBanner(section, ctx)); return;
        case 'd2d-callout': {
          sections.push(d2dCallout(section, ctx));
          if (section.querySelector('.more-benefits')) sections.push(d2dSteps(section, ctx));
          return;
        }
        case 'carousel': out = tileCarousel(section, ctx); break;
        case 'partners': out = tileCarousel(section, { ...ctx, partners: true }); break;
        case 'faq': out = faq(section, ctx); break;
        case 'elevate': out = elevate(section, ctx); break;
        case 'legal': {
          out = document.createElement('div');
          out.append(section);
          disclaimersLegalParser(section, ctx);
          break;
        }
        default:
          if (document.querySelector('.banner-400') && section.querySelector('h2') && section.querySelectorAll('p').length <= 2
            && !section.querySelector('.callout, img')) { out = introBand(section, ctx); break; }
          console.warn(`offer-landing: no parser for section ${section.tagName}#${section.id}.${section.className}; kept as default content`);
          out = defaultContent(section, ctx);
      }
      [].concat(out || []).forEach((o) => {
        if (clean(o.textContent) || o.querySelector('img')) sections.push(o);
      });
    });
    // the sticky offer bar sits right after the hero; it shows once the visitor scrolls past it
    if (sticky) {
      const isHero = (x) => (x.querySelector('table')?.textContent || '').trim().toLowerCase().startsWith('hero');
      const hero = sections.findIndex(isHero);
      sections.splice(hero >= 0 ? hero + 1 : 1, 0, sticky);
    }

    main.replaceChildren(...sections.flatMap((s, i) => (i ? [document.createElement('hr'), s] : [s])));
    vipCleanup('afterTransform', main, payload);
    WebImporter.rules.transformBackgroundImages(main, document);
    WebImporter.rules.adjustImageUrls(main, url, params.originalURL);

    return [{
      element: main,
      path: WebImporter.FileUtils.sanitizePath(path),
      report: { title: document.title, template: PAGE_TEMPLATE.name, blocks: used },
    }];
  },
};
