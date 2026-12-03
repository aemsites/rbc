/* eslint-disable */
/* global WebImporter */
/**
 * Parsers for the 2026-27 $150 student offer pages (/bank-accounts/students/offers/index(-b), mobile-prospect-lobby + FR).
 * Output mirrors the student pages already on the site (students/offers, youth-student-banking/advantage-banking-students)
 * and the team's $150 student hero fragment (/ca/en/fragments/pzn/pba-hero/student).
 */
import { clean, iconStrip, faq, defaultContent, productPath } from './offer-kit.js';

const el = (document, tag, html) => { const e = document.createElement(tag); if (html !== undefined) e.innerHTML = html; return e; };
const block = (document, name, cells) => WebImporter.Blocks.createBlock(document, { name, cells });
const meta = (document, cells) => block(document, 'Section Metadata', cells);
const img = (document, src, alt = '') => { const i = document.createElement('img'); i.setAttribute('src', src); i.setAttribute('alt', alt); return i; };

function inlineHtml(node) {
  const c = node.cloneNode(true);
  c.querySelectorAll('button.tooltip-trigger, .tooltip').forEach((t) => t.remove());
  c.querySelectorAll('b').forEach((b) => { const s = c.ownerDocument.createElement('strong'); s.innerHTML = b.innerHTML; b.replaceWith(s); });
  c.querySelectorAll('span').forEach((s) => s.replaceWith(...s.childNodes));
  c.querySelectorAll('br').forEach((br) => br.replaceWith(c.ownerDocument.createTextNode(' ')));
  return c.innerHTML.replace(/\s+/g, ' ').trim();
}

function backgroundUrl(node) {
  if (!node) return null;
  if (node.getAttribute('data-bg')) return node.getAttribute('data-bg');
  const view = node.ownerDocument.defaultView;
  const bg = (view && view.getComputedStyle ? view.getComputedStyle(node).backgroundImage : '') || node.style?.backgroundImage || '';
  return (bg.match(/url\(["']?([^"')]+)["']?\)/) || [])[1] || null;
}

const cta = (document, a) => el(document, 'p', `<strong><a href="${a.getAttribute('href')}">${clean(a.textContent)}</a></strong>`);

/** hero-banner (and the -b bundling-offer line) -> Hero (dark, content-right) */
export function studentHero(section, { document, extra }) {
  const s = el(document, 'div');
  const copy = el(document, 'div');
  const art = backgroundUrl(section) || backgroundUrl(section.querySelector('.section-inner') || section);
  if (art) copy.append(img(document, art));
  section.querySelectorAll('h2').forEach((h) => copy.append(el(document, 'h2', inlineHtml(h))));
  (extra || []).forEach((h) => copy.append(el(document, 'p', `<strong>${inlineHtml(h)}</strong>`)));
  section.querySelectorAll('p.subhead').forEach((p) => copy.append(el(document, 'p', inlineHtml(p))));
  const button = section.querySelector('a.btn');
  if (button) copy.append(cta(document, button));
  const note = section.querySelector('.disclaimer, .table-cell.disclaimer');
  if (note) copy.append(el(document, 'p', `<em>:timer: ${clean(note.textContent)}</em>`));
  s.append(block(document, 'Hero (dark, content-right)', [[copy]]));
  return s;
}

/** reward-section -> h2 + Product Summary: product, then one row per benefit (heading + copy), then the CTA label */
export function rewardSummary(section, { document, french }) {
  const s = el(document, 'div');
  const h2 = section.querySelector('h2');
  if (h2) s.append(el(document, 'h2', inlineHtml(h2)));
  const name = clean(section.querySelector('h3')?.textContent);
  const button = section.querySelector('a.btn');
  const path = productPath(button?.getAttribute('href'), french, name) || `/ca/${french ? 'fr' : 'en'}/products/advantage-banking-students`;
  const rows = [[el(document, 'p', `<a href="${path}">${path}</a>`)]];
  // the top benefits only; the ones behind "View More Top Benefits" are on the account page
  [...section.querySelectorAll('h4')].filter((h4) => !h4.closest('.collapse-content')).forEach((h4) => {
    const cell = el(document, 'div');
    cell.append(el(document, 'h3', inlineHtml(h4)));
    const p = h4.nextElementSibling;
    if (p && p.tagName === 'P') cell.append(el(document, 'p', inlineHtml(p)));
    rows.push([cell]);
  });
  if (button) rows.push([el(document, 'p', `<strong><a href="${button.getAttribute('href')}">${clean(button.textContent)}</a></strong>`)]);
  s.append(block(document, 'Product Summary', rows));
  s.append(meta(document, { background: '#f5f8f9' }));
  return s;
}

/** aqn: "Ready to open" -> h2 + intro, then per h3: h3 + Cards (icons, bordered) */
export function readyToOpen(section, { document }) {
  const s = el(document, 'div');
  const h2 = section.querySelector('h2');
  if (h2) s.append(el(document, 'h2', inlineHtml(h2)));
  const intro = h2?.nextElementSibling;
  if (intro && intro.tagName === 'P') s.append(el(document, 'p', inlineHtml(intro)));
  const headings = [...section.querySelectorAll('h3')];
  const boxes = [...section.querySelectorAll('.c-2, .c-3, .step-container')].filter((b) => b.querySelector('h5'));
  const leaves = boxes.filter((b) => !boxes.some((o) => o !== b && b.contains(o)));
  const owner = (box) => headings.filter((h) => h.compareDocumentPosition(box) & 4).pop();
  headings.forEach((h3, groupIndex) => {
    s.append(el(document, 'h3', inlineHtml(h3)));
    const group = h3.parentElement;
    const mine = leaves.filter((b) => owner(b) === h3);
    // expandable qualifying activities (question + detail) become an Accordion under the step cards
    const activities = [];
    const cards = mine.map((box, i) => {
      const h5 = box.querySelector('h5');
      const cell = el(document, 'div');
      cell.append(el(document, 'p', `<strong>${inlineHtml(h5)}</strong>`));
      const list = el(document, 'ul');
      box.querySelectorAll('p, .collapse-toggle').forEach((n) => {
        if (n === h5 || n.closest('.collapse-content')) return;
        if (n.classList.contains('collapse-toggle')) {
          const detail = n.parentElement.querySelector('.collapse-content .collapse-inner, .collapse-content');
          const answer = el(document, 'div');
          if (detail) [...detail.children].forEach((c) => answer.append(c.cloneNode(true)));
          activities.push([el(document, 'p', inlineHtml(n)), answer]);
          return;
        }
        const text = inlineHtml(n);
        if (!clean(text)) return;
        if (box.querySelectorAll('p').length > 1) list.append(el(document, 'li', text));
        else cell.append(el(document, 'p', text));
      });
      if (list.children.length) cell.append(list);
      const icon = box.querySelector('img');
      const iconCell = groupIndex > 0 ? el(document, 'p', `:number-${i + 1}:`) : (icon ? img(document, icon.getAttribute('src')) : '');
      return [iconCell, cell];
    });
    if (cards.length) s.append(block(document, 'Cards (icons, bordered)', cards));
    if (activities.length) s.append(block(document, 'Accordion', activities));
    [...group.querySelectorAll('p')].filter((p) => clean(p.textContent) && !boxes.some((b) => b.contains(p)) && owner(p) === h3)
      .forEach((p) => s.append(el(document, 'p', `<sub>${inlineHtml(p)}</sub>`)));
  });
  s.append(meta(document, { background: '#f3f7f8' }));
  return s;
}

/** body-carousel -> Carousel (single): slide image | eyebrow, h2, copy */
export function bannerCarousel(section, { document }) {
  const s = el(document, 'div');
  const slides = [...section.querySelectorAll('[class*="hero-slide-"]')].filter((n) => /\bhero-slide-\d+\b/.test(n.className));
  const rows = slides.map((slide) => {
    const content = el(document, 'div');
    const pre = slide.querySelector('.carousel-pre-text');
    if (pre) content.append(el(document, 'p', clean(pre.textContent)));
    const h2 = slide.querySelector('h2');
    if (h2) content.append(el(document, 'h2', inlineHtml(h2)));
    const post = slide.querySelector('.carousel-post-text');
    if (post) content.append(el(document, 'p', inlineHtml(post)));
    const art = backgroundUrl(slide) || slide.querySelector('img:not([src*="pause"]):not([src*="play"])')?.getAttribute('src');
    return art ? [img(document, art), content] : [content];
  }).filter((r) => clean(r[r.length - 1].textContent));
  if (rows.length) s.append(block(document, 'Carousel (single)', rows));
  return s;
}

/**
 * security-guarantee -> h2 + Cards (tile), as on the site's "Security You Can Count On" tiles:
 * copy | art + colour (a light tile, then a blue one)
 */
export function security(section, { document }) {
  const s = el(document, 'div');
  const h2 = section.querySelector('h2');
  if (h2) s.append(el(document, 'h2', inlineHtml(h2)));
  const rows = [...section.querySelectorAll('h3')].map((h3, i) => {
    const box = h3.closest('.grid-half, .block-inner, .callout') || h3.parentElement;
    const cell = el(document, 'div');
    cell.append(el(document, 'h3', inlineHtml(h3)));
    box.querySelectorAll('p').forEach((p) => { if (clean(p.textContent)) cell.append(el(document, 'p', inlineHtml(p))); });
    const art = el(document, 'div');
    box.querySelectorAll('img').forEach((i2) => art.append(img(document, i2.getAttribute('src'), '')));
    art.append(el(document, 'p', `art-top ${i ? 'blue' : 'grey'}`));
    return [cell, art];
  });
  if (rows.length) s.append(block(document, 'Cards (tile)', rows));
  s.append(meta(document, { width: 'm' }));
  return s;
}

/** student-offers (Avion logos) -> h2 + copy + Cards (logos) */
export function avionLogos(section, { document }) {
  const s = el(document, 'div');
  const h2 = section.querySelector('h2');
  if (h2) s.append(el(document, 'h2', inlineHtml(h2)));
  section.querySelectorAll('p').forEach((p) => { if (clean(p.textContent)) s.append(el(document, 'p', `<sub>${inlineHtml(p)}</sub>`)); });
  const seen = new Set();
  const rows = [...section.querySelectorAll('img')].filter((i) => {
    const src = i.getAttribute('src');
    if (seen.has(src)) return false;
    seen.add(src);
    return true;
  }).map((i) => [img(document, i.getAttribute('src'), i.getAttribute('alt') || '')]);
  if (rows.length) s.append(block(document, 'Cards (logos, marquee)', rows));
  s.append(meta(document, { background: 'linear-gradient(to bottom, #003168, #0061ce)', style: 'dark-background' }));
  return s;
}

/** On Campus -> Campus Picker: intro (photo | logo, h3, note), the select prompt, one row per campus */
export function onCampus(section, { document }) {
  const s = el(document, 'div');
  const imgs = [...section.querySelectorAll('img')].filter((i) => !i.closest('.campus-branch'));
  const left = imgs[0] ? img(document, imgs[0].getAttribute('src')) : '';
  const right = el(document, 'div');
  if (imgs[1]) right.append(el(document, 'p', `<img src="${imgs[1].getAttribute('src')}" alt="${imgs[1].getAttribute('alt') || ''}">`));
  const h3 = section.querySelector('h3');
  if (h3) right.append(el(document, 'h3', inlineHtml(h3)));
  const after = [...section.querySelectorAll('p.text-center')].pop();
  if (after) right.append(el(document, 'p', inlineHtml(after)));
  const rows = [[left, right]];
  const prompt = section.querySelector('select option[value="default"], select option:first-child');
  if (prompt) rows.push(['label', clean(prompt.textContent)]);
  const seen = new Set();
  section.querySelectorAll('.campus-branch').forEach((branch) => {
    const link = branch.querySelector('a.branch-link, a[href*="maps.rbcroyalbank.com"]');
    const name = clean(link?.textContent);
    if (!name || seen.has(name)) return;
    seen.add(name);
    const photo = branch.querySelector('img');
    const body = el(document, 'div');
    const title = branch.querySelector('h4');
    if (title) body.append(el(document, 'h4', clean(title.textContent)));
    body.append(el(document, 'p', `<a href="${link.getAttribute('href')}">${name}</a>`));
    branch.querySelectorAll('h5, p').forEach((n) => {
      if (n.contains(link) || !clean(n.textContent)) return;
      body.append(el(document, 'p', n.tagName === 'H5' ? `<strong>${clean(n.textContent)}</strong>` : inlineHtml(n)));
    });
    rows.push(photo ? [img(document, photo.getAttribute('src'), ''), body] : [body]);
  });
  s.append(block(document, 'Campus Picker', rows));
  return s;
}

/** Mobile app promo -> the shared fragment */
export function mobileApp(section, { document, french }) {
  const s = el(document, 'div');
  const path = `/ca/${french ? 'fr' : 'en'}/fragments/bank-with-rbc-mobile`;
  s.append(el(document, 'p', `<a href="${path}">${path}</a>`));
  return s;
}

/** FAQ -> h3 + Accordion (split) */
export function faqSplit(section, ctx) {
  const s = faq(section, ctx);
  const h2 = s.querySelector('h2');
  if (h2) { const h3 = ctx.document.createElement('h3'); h3.innerHTML = h2.innerHTML; h2.replaceWith(h3); }
  const table = s.querySelector('table');
  if (table) { const head = table.querySelector('tr th, tr td'); if (head) head.textContent = 'Accordion (split)'; }
  s.querySelectorAll('table + table, div > table').forEach(() => {});
  [...s.children].filter((c) => c.tagName === 'TABLE' && /section metadata/i.test(c.textContent.slice(0, 30))).forEach((m) => m.remove());
  return s;
}

/** additional-support -> h2 + Columns (rules) with icons */
const SUPPORT_ICONS = [[/appointment|rendez-vous/i, ':calendar:'], [/branch|succursale/i, ':branch:'], [/app|appli/i, ':mobile:']];
export function moreWays(section, { document }) {
  const s = el(document, 'div');
  const h2 = section.querySelector('h2');
  if (h2) s.append(el(document, 'h2', inlineHtml(h2)));
  const cols = [...section.querySelectorAll('h3')].map((h3) => {
    const box = h3.closest('.grid-one-third, .grid-half, .block-inner') || h3.parentElement;
    const cell = el(document, 'div');
    const icon = SUPPORT_ICONS.find(([re]) => re.test(h3.textContent))?.[1];
    if (icon) cell.append(el(document, 'p', icon));
    cell.append(el(document, 'h3', inlineHtml(h3)));
    box.querySelectorAll('p').forEach((p) => { if (clean(p.textContent)) cell.append(el(document, 'p', inlineHtml(p))); });
    box.querySelectorAll('a').forEach((a) => {
      if (a.closest('p')) return;
      const badge = a.querySelector('img');
      cell.append(badge ? el(document, 'p', `<a href="${a.getAttribute('href')}"><img src="${badge.getAttribute('src')}" alt="${badge.getAttribute('alt') || ''}"></a>`)
        : el(document, 'p', `<a href="${a.getAttribute('href')}">${clean(a.textContent)}</a>`));
    });
    return cell;
  });
  if (cols.length) s.append(block(document, 'Columns (rules)', [cols]));
  s.append(meta(document, { background: '#fafafa' }));
  return s;
}

/** -b "Bundle offer" strip under the hero -> Columns (shadow): art | label, h2, copy, link */
export function bundleStrip(section, { document }) {
  const s = el(document, 'div');
  const art = section.querySelector('img');
  const copy = el(document, 'div');
  const pill = section.querySelector('.snipe, .pill');
  if (pill) copy.append(el(document, 'p', `<em><u>${clean(pill.textContent)}</u></em>`));
  section.querySelectorAll('h2').forEach((h) => copy.append(el(document, 'h2', inlineHtml(h))));
  section.querySelectorAll('p.subhead').forEach((p) => copy.append(el(document, 'p', inlineHtml(p))));
  const link = section.querySelector('a.standalone-link');
  if (link) copy.append(el(document, 'p', `<a href="${link.getAttribute('href')}">${clean(link.textContent)}</a>`));
  s.append(block(document, 'Columns (shadow)', [[art ? img(document, art.getAttribute('src'), '') : '', copy]]));
  s.append(meta(document, { background: '#f3f4f5', width: 'm' }));
  return s;
}

/**
 * -b bundle -> h2 + lead + Bundle Selector (one account plus the featured card), then
 * "In this bundle" -> h2 + Cards (product, featured, offer) for both products.
 */
export function studentBundle(sections, { document, french }) {
  const out = [];
  const offer = sections.find((x) => x.matches('.bundle-offer'));
  const products = sections.find((x) => x.matches('.bundle-products')) || offer?.querySelector('.bundle-products');
  if (offer) {
    const s = el(document, 'div');
    const h2 = offer.querySelector('h2');
    if (h2) s.append(el(document, 'h2', inlineHtml(h2)));
    const lead = h2?.nextElementSibling;
    if (lead?.tagName === 'P') s.append(el(document, 'p', inlineHtml(lead)));
    const art = el(document, 'div');
    const picture = offer.querySelector('.bundle-offer__image img');
    if (picture) art.append(img(document, picture.getAttribute('src'), ''));
    const caption = offer.querySelector('.card-details-offer-caption');
    if (caption) art.append(el(document, 'p', `<em><u>${clean(caption.textContent)}</u></em>`));
    offer.querySelectorAll('.card-details-offer-content > p').forEach((p) => art.append(el(document, 'p', inlineHtml(p))));
    const head = el(document, 'div');
    const h3 = offer.querySelector('.bundle-offer__content h3');
    if (h3) head.append(el(document, 'h3', clean(h3.textContent)));
    const rows = [[art, head]];
    const content = offer.querySelector('.bundle-offer__content') || offer;
    const cta = content.querySelector('a.btn');
    const account = `/ca/${french ? 'fr' : 'en'}/products/advantage-banking-students`;
    rows.push([el(document, 'p', `<a href="${account}">${account}</a>`), cta ? el(document, 'p', `<a href="${cta.getAttribute('href')}">${clean(cta.textContent)}</a>`) : '']);
    const plus = [...content.querySelectorAll('p')].find((p) => /featured credit card|carte de crédit/i.test(p.textContent));
    if (plus) {
      const card = el(document, 'div');
      card.append(el(document, 'p', `<strong>${clean(plus.textContent)}</strong>`));
      const row = plus.nextElementSibling;
      const thumb = row?.querySelector('img');
      if (thumb) card.append(el(document, 'p', `<img src="${thumb.getAttribute('src')}" alt="">`));
      if (row) card.append(el(document, 'p', clean(row.textContent)));
      const fee = row?.nextElementSibling;
      if (fee?.tagName === 'P') card.append(el(document, 'p', inlineHtml(fee)));
      rows.push(['card', card]);
    }
    const note = [...content.querySelectorAll('.block-inner, p')].find((p) => /new rbc clients|nouveaux clients/i.test(p.textContent));
    if (note) rows.push(['note', el(document, 'p', inlineHtml(note))]);
    s.append(block(document, 'Bundle Selector', rows));
    s.append(meta(document, { background: '#f5f8f9' }));
    out.push(s);
  }
  if (products) {
    const s = el(document, 'div');
    const h2 = products.querySelector('h2');
    if (h2) s.append(el(document, 'h2', inlineHtml(h2)));
    const rows = [...products.querySelectorAll('section.card, .card')].map((card) => {
      const name = clean(card.querySelector('h3, h4')?.textContent);
      const href = card.querySelector('a[href*="pid1="]')?.getAttribute('href');
      const path = productPath(href, french, name);
      return path ? [el(document, 'p', `<a href="${path}">${path}</a>`)] : null;
    }).filter(Boolean);
    if (rows.length) s.append(block(document, 'Cards (product, featured, offer)', rows));
    s.append(meta(document, { background: '#f5f8f9' }));
    out.push(s);
  }
  return out;
}

/** In-page link bar -> Sticky Bar: one #id link per anchored section, in page order */
export function anchorBar(nav, { document, ids }) {
  const s = el(document, 'div');
  const links = [...nav.querySelectorAll('a')].map((a, i) => (ids[i]
    ? el(document, 'p', `<a href="#${ids[i]}">${clean(a.textContent)}</a>`) : null)).filter(Boolean);
  if (links.length) s.append(block(document, 'Sticky Bar', [links]));
  return s;
}

export { iconStrip, defaultContent };
