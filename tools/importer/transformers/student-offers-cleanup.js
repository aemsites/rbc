/* eslint-disable */
/* global WebImporter */

/**
 * Transformer: RBC student offers landing page (template "student-offers",
 * /bank-accounts/students/offers/*) cleanup + page Metadata.
 *
 * Selectors verified against migration-work/cleaned.html:
 *   header, #side-menu-id, footer                       site chrome
 *   main > #custom-nav.anchor-bar2                      floating sticky offer bar (excluded)
 *   main > section#more-cs.more-content.collapse        hidden "How do I qualify?" panel; the
 *                                                       analysis keeps only the toggle link
 *   .popup_wrapper / .popup_background                  tooltips + the unused
 *                                                       #right-account-guarantee-modal (#modal_ADVSD
 *                                                       and #redeem-modal were already moved to
 *                                                       fragments by student-offers-modals.js)
 *   #onetrust-consent-sdk, .grecaptcha-badge            cookie banner, recaptcha
 *   [id^="batBeacon"], iframe (doubleclick), .high-contrast-test, ul.ui-autocomplete
 *   #custom-banner > img                                revised-energy-lines.png (the "lines"
 *                                                       hero variant draws it)
 *   #custom-banner img.mobile-only                      mobile copy of the AirPods image
 *   #everyday > img, .bank-with-rbc-mobile > img        CSS-style backdrops; carried as
 *                                                       Section Metadata background by
 *                                                       student-offers-sections.js
 *   #vantageCollapseContainer .mobile-only-flex         mobile copy of the Vantage carousel
 *   .is-content, .vantage-carousel-item p.is            hidden International-student copies
 *   div.app-mobile-image.mobile-only                    empty mobile phone placeholder
 *   br.mobile-only / br.desktop-only                    responsive line breaks
 *
 * beforeTransform: build the Metadata block (head + language switcher still present), drop
 * chrome / duplicates that would confuse block parsers, point footnote sup links at their
 * #legal-N notes. (The qualify toggle and its hidden #more-cs panel become an accordion in
 * parsers/accordion-qualify.js; #more-cs itself is removed afterwards.)
 * afterTransform: remove leftovers, tracking attributes, empty nodes; keep one Metadata block
 * at the end. HTML comments are left alone (parsers may write field hints).
 */

const H = { before: 'beforeTransform', after: 'afterTransform' };
const ORIGIN = 'https://www.rbcroyalbank.com';
const PAGE_TITLE = 'Get AirPods 4 with RBC Student Bank Account offer | $0 Monthly Fee | RBC Royal Bank Canada';

// Preview rejects SVGs over its size limit (~40 KB). These source SVGs (mostly PNGs wrapped in
// SVG) were rendered to 2x PNGs and stored in Document Authoring: EN beside the page, FR in the
// shared /media folder (where the FR page's author had already put them).
const DA_MEDIA = 'https://content.da.live/aemsites/rbc/bank-accounts/students/.offers';
const DA_SHARED_MEDIA = 'https://content.da.live/aemsites/rbc/media';
const OVERSIZED_SVGS = {
  '/bank-accounts/students/offers/_assets-custom/images/2026/student_account_seal_en.svg': 'student-account-seal-en.png',
  '/dvl/v1.0/assets/images/misc/digital-banking-seal-en.svg': 'digital-banking-seal-en.png',
  '/credit-cards/transformer/img/cards/glider-ion-img.svg': 'glider-ion-img.png',
  '/credit-cards/transformer/img/cards/glider-imt-img.svg': 'glider-imt-img.png',
  '/bank-accounts/students/offers/_assets-custom/images/vvd-card-en.svg': 'vvd-card-en.png',
  '/dms/students/multi/offer-m-or-b/_assets-custom/images/rbc-mobile-app-logo.svg': 'rbc-mobile-app-logo.png',
  '/bank-accounts/students/offers/_assets-custom/images/2026/student_account_seal_fr.svg': `${DA_SHARED_MEDIA}/student_account_seal_fr.png`,
  '/dvl/v1.0/assets/images/misc/digital-banking-seal-fr.svg': `${DA_SHARED_MEDIA}/digital-banking-seal-fr.png`,
  '/bank-accounts/_assets-custom/images/apple-music-img-fr.svg': `${DA_SHARED_MEDIA}/apple-music-img-fr.png`,
  '/fr/comptes-bancaires/etudiants/offres/_assets-custom/images/vvd-card-fr.svg': `${DA_SHARED_MEDIA}/vvd-card-fr-mob.png`,
};

// Page metadata the FR page's author added in DA (live has no head tags for them), kept on import.
const AUTHORED_METADATA = {
  '/fr/comptes-bancaires/etudiants/offres': {
    'breadcrumb-title': 'Forfait bancaire avantage RBC pour étudiant',
    'page-type': 'campaign',
  },
};

// Head values from migration-work/metadata.json, used only when the DOM being imported has
// no <head> meta tags (e.g. a body-only snapshot). Keyed by document path.
const FALLBACK_METADATA = {
  '/bank-accounts/students/offers': {
    title: PAGE_TITLE,
    description: 'Open an RBC student bank account by Nov 3, 2026 and get AirPods 4 + 3 months of Apple Music. No monthly fee for students 13+. Complete 2 simple tasks to qualify.',
    image: 'https://www.rbcroyalbank.com/bank-accounts/students/offers/_assets-custom/images/banner-img-en.jpg',
    keywords: 'student bank account offers, student account offer, what banks offer free student accounts, student banking offer',
  },
};

const CHROME = [
  'header',
  '#skip-nav',
  '#side-menu-id',
  '.side-menu',
  'footer',
  '#custom-nav',
  '.anchor-bar2',
  '.popup_wrapper',
  '.popup_background',
  '#onetrust-consent-sdk',
  '.grecaptcha-badge',
  '[id^="batBeacon"]',
  '.high-contrast-test',
  'ul.ui-autocomplete',
  'iframe',
];

function text(el) {
  return el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
}

function metaContent(doc, selector) {
  const el = doc.querySelector(selector);
  return el ? (el.getAttribute('content') || '').trim() : '';
}

function absUrl(href) {
  try {
    return new URL(href, ORIGIN).href;
  } catch (e) {
    return href;
  }
}

/** Site-relative path for rbcroyalbank.com links (strip .html and trailing /index). */
function sitePath(href) {
  if (!href) return '';
  let u;
  try {
    u = new URL(href, ORIGIN);
  } catch (e) {
    return href;
  }
  if (!/(^|\.)rbcroyalbank\.com$/i.test(u.hostname) && !/^(localhost|127\.0\.0\.1)$/i.test(u.hostname)) {
    return u.href;
  }
  const p = u.pathname.replace(/\.html?$/i, '').replace(/\/index$/i, '').replace(/\/+$/, '');
  return p || '/';
}

function cleanTitle(raw) {
  const t = (raw || '').replace(/[\n\t]/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length % 2 === 0) {
    const half = t.slice(0, t.length / 2);
    if (half && half === t.slice(t.length / 2)) return half.trim();
  }
  return t;
}

function isMetadataTable(table) {
  const first = table.querySelector('tr > th, tr > td');
  return !!first && text(first).toLowerCase() === 'metadata';
}

/** Document path of the page being imported (params.originalURL, else the template's only URL). */
function pagePath(payload) {
  const urls = (payload && payload.template && payload.template.urls) || [];
  const raw = (payload && payload.params && payload.params.originalURL) || (urls.length === 1 ? urls[0] : '');
  return raw ? sitePath(raw) : '';
}

function buildMetadata(element, doc, payload) {
  const cells = {};
  const fallback = FALLBACK_METADATA[pagePath(payload)] || {};

  cells.title = cleanTitle(doc.title || text(doc.querySelector('title'))) || fallback.title || PAGE_TITLE;

  const desc = metaContent(doc, 'meta[name="description"]') || metaContent(doc, 'meta[property="og:description"]') || fallback.description;
  if (desc) cells.description = desc;

  const image = metaContent(doc, 'meta[property="og:image"]') || metaContent(doc, 'meta[name="twitter:image"]') || fallback.image;
  if (image) {
    const img = doc.createElement('img');
    img.setAttribute('src', absUrl(image));
    cells.image = img;
  }

  const keywords = metaContent(doc, 'meta[name="keywords"]') || fallback.keywords;
  if (keywords) cells.keywords = keywords;

  // Page language: an FR page (/fr/...) needs lang so the site picks the fr placeholders sheet.
  const path = pagePath(payload);
  const isFr = /^\/fr(\/|$)/.test(path);
  if (isFr) cells.lang = 'fr-CA';

  // Structured data: live's head JSON-LD blocks, as one json-ld array (the site writes it back out).
  // import-student-offers.js onLoad copies them into meta[name="excat-json-ld"] (the transform's
  // document has no <script> tags); direct <script> tags are read too, for other import paths.
  let sources = [...doc.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent);
  const stash = doc.querySelector('meta[name="excat-json-ld"]');
  if (!sources.length && stash) {
    try { sources = JSON.parse(stash.getAttribute('content')); } catch (e) { sources = []; }
  }
  if (stash) stash.remove();
  const ld = sources.map((s) => {
    try { return JSON.parse(s); } catch (e) { return null; }
  }).filter(Boolean);
  if (ld.length) cells['json-ld'] = JSON.stringify(ld.length === 1 ? ld[0] : ld);

  // The other language: hreflang link, else the header language switcher (a.lang-fr / a.lang-en).
  const other = isFr ? { codes: ['en-ca', 'en'], link: 'a.lang-en[href]', key: 'hreflang-en-ca' }
    : { codes: ['fr-ca', 'fr'], link: 'a.lang-fr[href]', key: 'hreflang-fr-ca' };
  let alt = '';
  doc.querySelectorAll('link[rel="alternate"][hreflang]').forEach((link) => {
    const lang = (link.getAttribute('hreflang') || '').toLowerCase();
    if (!alt && other.codes.includes(lang)) alt = link.getAttribute('href');
  });
  if (!alt) {
    const switcher = element.querySelector(other.link) || doc.querySelector(other.link);
    if (switcher) alt = switcher.getAttribute('href');
  }
  if (alt) cells[other.key] = sitePath(alt);

  Object.assign(cells, AUTHORED_METADATA[path] || {});

  // No "template" row: templates/ only has article, newcomer-article and product.
  return WebImporter.Blocks.createBlock(doc, { name: 'Metadata', cells });
}

/** Footnote sup links ("javascript:void(0)" / "#" + offscreen label) -> #legal-N when the note exists. */
function fixFootnotes(element, doc) {
  element.querySelectorAll('sup a').forEach((a) => {
    a.querySelectorAll('span.offscreen').forEach((s) => s.remove());
    const href = a.getAttribute('href') || '';
    if (href && href !== '#' && !/^javascript:/i.test(href)) return;
    const marker = text(a);
    const id = `legal-${marker.toLowerCase()}`;
    if (marker && element.querySelector(`[id="${id}"]`)) {
      a.setAttribute('href', `#${id}`);
      a.textContent = marker;
    } else {
      a.replaceWith(doc.createTextNode(marker));
    }
  });
}

/** Desktop Vantage copy uses a <video> for Card Lock; take the mobile copy's still image. */
function keepOneVantageCopy(element) {
  const container = element.querySelector('#vantageCollapseContainer');
  if (!container) return;
  const mobile = container.querySelector('.mobile-only-flex');
  if (!mobile) return;
  const desktopItems = [...container.querySelectorAll('.desktop-only .vantage-carousel-item')];
  const mobileItems = [...mobile.querySelectorAll('.vantage-carousel-item')];
  desktopItems.forEach((item, i) => {
    const video = item.querySelector('video');
    if (!video || item.querySelector('img')) return;
    const still = mobileItems[i] && mobileItems[i].querySelector('img');
    if (still) video.replaceWith(still.cloneNode(true));
  });
  mobile.remove();
}

export default function transform(hookName, element, payload) {
  const doc = (payload && payload.document) || element.ownerDocument || document;

  if (hookName === H.before) {
    // 1. Page metadata while head tags and the language switcher still exist.
    element.append(buildMetadata(element, doc, payload));

    // 2. Chrome, overlays, tracking.
    WebImporter.DOMUtils.remove(element, CHROME);

    // 3. Duplicated / hidden copies (import once).
    WebImporter.DOMUtils.remove(element, [
      '#custom-banner > img',
      '#custom-banner img.mobile-only',
      '#everyday > img',
      '.bank-with-rbc-mobile > img',
      'div.app-mobile-image.mobile-only',
      '.is-content',
      '.vantage-carousel-item p.is',
    ]);
    keepOneVantageCopy(element);
    element.querySelectorAll('br.mobile-only, br.desktop-only').forEach((br) => br.replaceWith(doc.createTextNode(' ')));

    // 4. Footnotes, before the disclaimers parser replaces the #legal-N rows.
    fixFootnotes(element, doc);
  }

  if (hookName === H.after) {
    WebImporter.DOMUtils.remove(element, [
      ...CHROME,
      // Removed here (not before) so section:nth-of-type() fallback selectors keep counting it.
      'section#more-cs',
      // Carousel controls left outside parsed tiles.
      '.carousel-button',
      '.carousel-button-mobile',
      '.glider-skip',
      '.carousel-progress__bar-wrapper',
      'noscript',
      'script',
      'style',
      'link',
    ]);

    // Tracking attributes.
    element.querySelectorAll('*').forEach((el) => {
      [...el.attributes].forEach((attr) => {
        if (/^(data-dig-|data-analytics|data-track|onclick$)/i.test(attr.name)) el.removeAttribute(attr.name);
      });
    });

    // Analytics beacons (1x1 tracking images).
    element.querySelectorAll('img').forEach((img) => {
      const src = img.getAttribute('src') || '';
      if (/bat\.bing\.com|facebook\.com\/tr|doubleclick\.net|google-analytics\.com|googletagmanager\.com/i.test(src)) img.remove();
    });

    // Site-relative links point at pages on the new site, which have no .html extension.
    element.querySelectorAll('a[href^="/"]:not([href^="//"])').forEach((a) => {
      const href = a.getAttribute('href');
      const [, path, rest = ''] = /^([^?#]*)(.*)$/.exec(href);
      const clean = path.replace(/\.html?$/i, '').replace(/\/index$/i, '') || '/';
      if (clean !== path) a.setAttribute('href', clean + rest);
    });

    // Root-relative images -> absolute source URLs.
    element.querySelectorAll('img[src^="/"]:not([src^="//"])').forEach((img) => {
      img.setAttribute('src', absUrl(img.getAttribute('src')));
    });
    element.querySelectorAll('img[src$=".svg"]').forEach((img) => {
      let path = '';
      try { path = new URL(img.getAttribute('src'), ORIGIN).pathname; } catch (e) { return; }
      const png = OVERSIZED_SVGS[path];
      if (png) img.setAttribute('src', /^https?:/.test(png) ? png : `${DA_MEDIA}/${png}`);
    });

    // Zero-width characters.
    const walker = doc.createTreeWalker(element, 4 /* NodeFilter.SHOW_TEXT */);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (/[​﻿]/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/[​﻿]/g, '');
    }

    // Empty sups (their only link was an International-student copy) and empty paragraphs.
    element.querySelectorAll('sup').forEach((sup) => {
      if (!sup.textContent.trim()) sup.remove();
    });
    element.querySelectorAll('p').forEach((p) => {
      if (p.closest('table')) return;
      const t = p.textContent.replace(/[ \s]/g, '');
      if (!t && !p.querySelector('img, picture, video, a')) p.remove();
    });

    // Keep exactly one Metadata block, at the very end.
    const metaTables = [...element.querySelectorAll('table')].filter(isMetadataTable);
    if (metaTables.length) {
      const keep = metaTables[0];
      metaTables.slice(1).forEach((t) => t.remove());
      element.append(keep);
      if (doc.head) {
        doc.head.querySelectorAll('title, meta[name="description"], meta[name="keywords"], meta[property^="og:"], meta[name^="og:"], meta[name^="twitter:"], meta[property^="twitter:"]')
          .forEach((m) => m.remove());
      }
    }
  }
}
