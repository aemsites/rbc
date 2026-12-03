/* eslint-disable */
/* global WebImporter */
// 2026-27 $150 student offer pages (index, index-b, mobile-prospect-lobby; EN + FR).
// The earlier AirPods design is import-student-offers.js; this layout replaced it on Nov 3, 2026.

import disclaimersLegalParser from './parsers/disclaimers-legal.js';
import {
  studentHero, rewardSummary, readyToOpen, bannerCarousel, security, avionLogos, onCampus, mobileApp, faqSplit, moreWays,
  studentBundle, iconStrip, defaultContent,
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
    let heroExtra = [];
    const bundles = [];
    top.forEach((section) => {
      if (!clean(section.textContent) && !section.querySelector('img')) return;
      const kind = classify(section);
      used.push(kind);
      // index and the mobile lobby are version A; the A/B tool can serve the -b bundle there too
      if ((kind === 'hero-extra' || kind === 'bundle') && !isB) return;
      if (kind === 'hero-extra') {
        heroExtra = [...section.querySelectorAll('h2, h3')];
        const copy = sections.find((s) => /hero/i.test(s.querySelector('table')?.textContent.slice(0, 30) || ''))?.querySelector('td > div');
        heroExtra.forEach((h) => copy?.querySelector('h2:last-of-type')?.after(Object.assign(document.createElement('p'), { innerHTML: `<strong>${h.innerHTML.replace(/\s+/g, " ").trim()}</strong>` })));
        return;
      }
      if (kind === 'bundle') { bundles.push(section); return; }
      let out;
      switch (kind) {
        case 'skip': case 'title': return;
        case 'hero': out = studentHero(section, { ...ctx, extra: heroExtra }); break;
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
      if (out && (clean(out.textContent) || out.querySelector('img'))) sections.push(out);
    });
    // the -b page's bundle sits after the banner carousel
    if (bundles.length) {
      const at = sections.findIndex((s) => s.querySelector('table') && /carousel/i.test(s.querySelector('table').textContent.slice(0, 40)));
      sections.splice(at >= 0 ? at + 1 : sections.length - 1, 0, studentBundle(bundles, ctx));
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
