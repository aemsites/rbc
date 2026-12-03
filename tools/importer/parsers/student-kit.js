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
  section.querySelectorAll('h4').forEach((h4) => {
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
    const cards = mine.map((box, i) => {
      const h5 = box.querySelector('h5');
      const cell = el(document, 'div');
      cell.append(el(document, 'p', `<strong>${inlineHtml(h5)}</strong>`));
      const list = el(document, 'ul');
      box.querySelectorAll('p, .collapse-toggle').forEach((n) => {
        if (n === h5 || n.closest('.collapse-content')) return;
        const text = n.classList.contains('collapse-toggle') ? clean(n.textContent) : inlineHtml(n);
        if (!clean(text)) return;
        if (n.classList.contains('collapse-toggle') || box.querySelectorAll('p').length > 1) list.append(el(document, 'li', text));
        else cell.append(el(document, 'p', text));
      });
      if (list.children.length) cell.append(list);
      const icon = box.querySelector('img');
      const iconCell = groupIndex > 0 ? el(document, 'p', `:number-${i + 1}:`) : (icon ? img(document, icon.getAttribute('src')) : '');
      return [iconCell, cell];
    });
    if (cards.length) s.append(block(document, 'Cards (icons, bordered)', cards));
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

/** security-guarantee -> h2 + Cards (icons) */
export function security(section, { document }) {
  const s = el(document, 'div');
  const h2 = section.querySelector('h2');
  if (h2) s.append(el(document, 'h2', inlineHtml(h2)));
  const rows = [...section.querySelectorAll('h3')].map((h3) => {
    const box = h3.closest('.grid-half, .block-inner, .callout') || h3.parentElement;
    const icon = [...box.querySelectorAll('img')].pop();
    const cell = el(document, 'div');
    cell.append(el(document, 'h3', inlineHtml(h3)));
    box.querySelectorAll('p').forEach((p) => { if (clean(p.textContent)) cell.append(el(document, 'p', inlineHtml(p))); });
    return [icon ? img(document, icon.getAttribute('src'), '') : '', cell];
  });
  if (rows.length) s.append(block(document, 'Cards (icons)', rows));
  s.append(meta(document, { background: '#f5f8f9' }));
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
  if (rows.length) s.append(block(document, 'Cards (logos)', rows));
  return s;
}

/** On Campus -> Columns: campus image | logo, h3, campus branch links */
export function onCampus(section, { document }) {
  const s = el(document, 'div');
  const imgs = [...section.querySelectorAll('img')].filter((i) => !i.closest('.campus-branch'));
  const left = imgs[0] ? img(document, imgs[0].getAttribute('src')) : '';
  const right = el(document, 'div');
  if (imgs[1]) right.append(img(document, imgs[1].getAttribute('src')));
  const h3 = section.querySelector('h3');
  if (h3) right.append(el(document, 'h3', inlineHtml(h3)));
  const list = el(document, 'ul');
  const seen = new Set();
  section.querySelectorAll('a.branch-link, a[href*="maps.rbcroyalbank.com"]').forEach((a) => {
    const name = clean(a.textContent);
    if (!name || seen.has(name)) return;
    seen.add(name);
    list.append(el(document, 'li', `<a href="${a.getAttribute('href')}">${name}</a>`));
  });
  if (list.children.length) right.append(list);
  const after = [...section.querySelectorAll('p.text-center')].pop();
  if (after) right.append(el(document, 'p', inlineHtml(after)));
  s.append(block(document, 'Columns', [[left, right]]));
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

/** -b bundle: "Unlock even more value" + "In this bundle" -> h2 + copy + Cards (product) */
export function studentBundle(sections, { document, french }) {
  const s = el(document, 'div');
  sections.forEach((section) => {
    section.querySelectorAll(':scope h2').forEach((h2) => s.append(el(document, 'h2', inlineHtml(h2))));
  });
  const all = sections.map((x) => x.cloneNode(true));
  const copy = all.flatMap((x) => [...x.querySelectorAll('p')]).filter((p) => !p.closest('section.card') && clean(p.textContent)).slice(0, 3);
  copy.forEach((p) => s.append(el(document, 'p', inlineHtml(p))));
  const rows = all.flatMap((x) => [...x.querySelectorAll('section.card')]).map((card) => {
    const name = clean(card.querySelector('h3, h4')?.textContent);
    const href = card.querySelector('a[href*="pid1="]')?.getAttribute('href');
    const path = productPath(href, french, name);
    return path ? [el(document, 'p', `<a href="${path}">${path}</a>`)] : null;
  }).filter(Boolean);
  if (rows.length) s.append(block(document, 'Cards (product)', rows));
  s.append(meta(document, { background: '#f5f8f9' }));
  return s;
}

export { iconStrip, defaultContent };
