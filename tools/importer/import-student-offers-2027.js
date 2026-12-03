/* eslint-disable */
/* global WebImporter */
// 2026-27 $150 student offer pages (index, index-b, mobile-prospect-lobby; EN + FR).
// The earlier AirPods design is import-student-offers.js; this layout replaced it on Nov 3, 2026.

import disclaimersLegalParser from './parsers/disclaimers-legal.js';
import {
  studentHero, rewardSummary, readyToOpen, bannerCarousel, security, avionLogos, onCampus, mobileApp, faqSplit, moreWays,
  studentBundle, bundleStrip, anchorBar, iconStrip, defaultContent,
} from './parsers/student-kit.js';
import { clean } from './parsers/offer-kit.js';
import vipCleanup, { pageInfo } from './transformers/vip-cleanup.js';

const PAGE_TEMPLATE = {
  name: 'student-offers-2027',
  urls: [
    'https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html',
    'https://www.rbcroyalbank.com/fr/comptes-bancaires/etudiants/offres/index.html',
    'https://www.rbcroyalbank.com/bank-accounts/students/offers/index-b.html',
    'https://www.rbcroyalbank.com/fr/comptes-bancaires/etudiants/offres/index-b.html',
    'https://www.rbcroyalbank.com/bank-accounts/students/offers/mobile-prospect-lobby.html',
    'https://www.rbcroyalbank.com/fr/comptes-bancaires/etudiants/offres/mobile-prospect-lobby.html',
  ],
  description: '2026-27 $150 student offer: hero, product summary, awards, ready-to-open steps, banner carousel, security, Avion logos, On Campus, app, FAQ, more ways, legal',
};

// add an Id row to the section's Section Metadata (or a new one), so #id links can jump to it
function addSectionId(document, section, id) {
  const meta = [...section.querySelectorAll(':scope > table')]
    .find((t) => /^section metadata$/i.test(t.querySelector('tr')?.textContent.trim() || ''));
  if (!meta) {
    section.append(WebImporter.Blocks.createBlock(document, { name: 'Section Metadata', cells: { Id: id } }));
    return;
  }
  const row = document.createElement('tr');
  row.innerHTML = `<td>Id</td><td>${id}</td>`;
  (meta.querySelector('tbody') || meta).append(row);
}

function classify(section) {
  const id = section.id || '';
  const cls = typeof section.className === 'string' ? section.className : '';
  if (section.tagName === 'NAV' || /in-page-links|sticky/.test(cls) || id === 'sticky-wrapper') return 'skip';
  if (section.tagName === 'H1') return 'title';
  if (/hero-banner/.test(cls)) return 'hero';
  if (/bundling-offer/.test(cls)) return 'hero-extra';
  if (/bundle-offer|bundle-products/.test(cls) || section.querySelector('.bundle-products')) return 'bundle';
  if (/reward-section/.test(cls)) return 'reward';
  if (section.querySelector('.awards') || /award winning|primée/i.test(clean(section.textContent).slice(0, 60))) return 'awards';
  if (/\baqn\b/.test(cls)) return 'ready';
  if (id === 'body-carousel' || /banner-container/.test(cls)) return 'carousel';
  if (id === 'security-guarantee') return 'security';
  if (/student-offers/.test(cls)) return 'avion';
  if (section.querySelector('.campus-branch, a.branch-link')) return 'campus';
  if (section.querySelector('img[src*="app_phone"], .rating-score')) return 'app';
  if (/faqs/.test(cls)) return 'faq';
  if (/additional-support/.test(cls)) return 'more';
  if (/disclaimer/.test(cls)) return 'legal';
  return 'default';
}

export default {
  transform: (payload) => {
    const { document, url, params } = payload;
    const main = document.body;
    const { path, french, legacy } = pageInfo(payload);
    const isB = /index-b\.html$/.test(legacy);
    params.legalIds = {};
    params.metadata = { 'page-type': 'campaign' };
    if (/mobile-prospect-lobby/.test(legacy)) params.metadata.header = 'none';

    // backgrounds are CSS; read them before the cleanup detaches anything
    document.querySelectorAll('section.hero-banner, [class*="hero-slide"]').forEach((n) => {
      const bg = document.defaultView.getComputedStyle(n).backgroundImage;
      const src = (bg.match(/url\(["']?([^"')]+)["']?\)/) || [])[1];
      if (src) n.setAttribute('data-bg', src);
    });
    const titleText = clean(document.querySelector('h1')?.textContent);

    vipCleanup('beforeTransform', main, payload);

    const ctx = { document, url, params, french };
    const sections = [];
    const used = [];
    if (titleText) { const t = document.createElement('div'); t.innerHTML = `<h1>${titleText}</h1>`; sections.push(t); }
    const top = [...main.children].flatMap((c) => (c.tagName === 'DIV' && !c.id && !c.className && c.querySelector('section') ? [...c.children] : [c]));
    // the in-page link bar scrolls to the page's .anchor sections in order; give those sections ids
    const nav = top.find((n) => n.matches?.('nav.in-page-links')) || main.querySelector('nav.in-page-links');
    // links pair with all anchors as served; version A then drops the bundle's (it has no bundle)
    const anchors = top.filter((n) => /\banchor\b/.test(typeof n.className === 'string' ? n.className : ''));
    const slug = (t) => clean(t).toLowerCase().replace(/[^a-z0-9à-ÿ]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    const ids = nav ? [...nav.querySelectorAll('a')].map((a) => slug(a.textContent)) : [];
    const kept = (n) => isB || !/bundle/.test(n.className);
    const idOf = new Map(anchors.map((n, i) => [n, kept(n) ? ids[i] : null]).filter(([, id]) => id));
    const bundles = [];
    top.forEach((section) => {
      if (!clean(section.textContent) && !section.querySelector('img')) return;
      const kind = classify(section);
      used.push(kind);
      // index and the mobile lobby are version A; the A/B tool can serve the -b bundle there too
      if ((kind === 'hero-extra' || kind === 'bundle') && !isB) return;
      if (kind === 'bundle') { bundles.push(section); return; }
      let out;
      switch (kind) {
        case 'skip':
          if (section === nav && idOf.size) out = anchorBar(nav, { ...ctx, ids: anchors.map((a) => idOf.get(a)) });
          else return;
          break;
        case 'title': return;
        case 'hero-extra': out = bundleStrip(section, ctx); break;
        case 'hero': out = studentHero(section, ctx); break;
        case 'reward': out = rewardSummary(section, ctx); break;
        case 'awards': out = iconStrip(section, ctx); break;
        case 'ready': out = readyToOpen(section, ctx); break;
        case 'carousel': out = bannerCarousel(section, ctx); break;
        case 'security': out = security(section, ctx); break;
        case 'avion': out = avionLogos(section, ctx); break;
        case 'campus': out = onCampus(section, ctx); break;
        case 'app': out = mobileApp(section, ctx); break;
        case 'faq': out = faqSplit(section, ctx); break;
        case 'more': out = moreWays(section, ctx); break;
        case 'legal': {
          out = document.createElement('div');
          out.append(section);
          disclaimersLegalParser(section, ctx);
          break;
        }
        default:
          console.warn(`student-offers-2027: no parser for ${section.tagName}#${section.id}.${section.className}; kept as default content`);
          out = defaultContent(section, ctx);
      }
      if (out && (clean(out.textContent) || out.querySelector('img'))) {
        if (idOf.has(section)) addSectionId(document, out, idOf.get(section));
        sections.push(out);
      }
    });
    // the -b page's bundle sits after the banner carousel
    if (bundles.length) {
      const at = sections.findIndex((s) => s.querySelector('table') && /carousel/i.test(s.querySelector('table').textContent.slice(0, 40)));
      const built = studentBundle(bundles, ctx);
      const anchored = bundles.find((b) => idOf.has(b));
      if (anchored && built[0]) addSectionId(document, built[0], idOf.get(anchored));
      sections.splice(at >= 0 ? at + 1 : sections.length - 1, 0, ...built);
    }

    main.replaceChildren(...sections.flatMap((s, i) => (i ? [document.createElement('hr'), s] : [s])));
    vipCleanup('afterTransform', main, payload);
    WebImporter.rules.adjustImageUrls(main, url, params.originalURL);

    return [{
      element: main,
      path: WebImporter.FileUtils.sanitizePath(path),
      report: { title: document.title, template: PAGE_TEMPLATE.name, blocks: used },
    }];
  },
};
