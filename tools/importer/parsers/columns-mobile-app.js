/* eslint-disable */
/* global WebImporter */
/**
 * Parser for columns-mobile-app. Base: columns (existing block), variant "mobile-app"
 * -> "Columns (mobile-app)".
 * Source: https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html (.bank-with-rbc-mobile)
 *
 * Source shape (block-context/columns-mobile-app/source.html):
 *   .bank-with-rbc-mobile > [img background (removed by the cleanup transformer)]
 *     > .flex > img.app-mobile-image (phone)
 *             > .mobile-app-content: h2 (+ sup 22, + empty sup), p,
 *                 .grid-wpr > .grid-half: p "Already a client?", p > a.device-apple + a.device-android (badges), p "Or text ..."
 *                           > .grid-half > .rating-container: img.rating-rbc-logo (app icon),
 *                                 .rating-content > .top > img.rating-star + p.rating-score (4.7/5 + sup 30),
 *                                 p.rating-counts
 *
 * The live badges use page-relative srcs; they are made absolute against the page URL.
 *
 * Output (blocks/columns/columns.js mobile-app treatment):
 *   row 1: phone image | h2, p, p, p (badge links), p, p (app icon), p (star + <strong>4.7/5</strong><sup>30</sup>), p (rating count)
 */
const PAGE_URL = 'https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html';

/** Page-relative srcs ("_assets-custom/img/apple_store.png", the store badges) -> absolute */
function absolutize(img, document) {
  const src = img.getAttribute('src') || '';
  if (!src || /^(https?:|data:|\/|\.\/)/i.test(src)) return img;
  const base = /^https?:/i.test(document.baseURI || '') ? document.baseURI : PAGE_URL;
  try { img.setAttribute('src', new URL(src, base).href); } catch (e) { /* keep as is */ }
  return img;
}

function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function tidy(el) {
  // hidden International-student footnotes (also removed by the cleanup transformer)
  el.querySelectorAll('.is-content, .is').forEach((n) => n.remove());
  el.querySelectorAll('sup').forEach((sup) => {
    if (!clean(sup.textContent)) sup.remove();
    else [...sup.childNodes].filter((c) => c.nodeType === 3 && !c.nodeValue.trim()).forEach((c) => c.remove());
  });
  el.querySelectorAll('.offscreen').forEach((n) => n.remove());
  el.innerHTML = clean(el.innerHTML).replace(/\s+(<sup)/g, '$1');
  return el;
}

function para(document, nodes) {
  const p = document.createElement('p');
  p.append(...nodes);
  return p;
}

export default function parse(element, { document }) {
  const contentCol = element.querySelector('.mobile-app-content') || element;
  const phone = [...element.querySelectorAll('img.app-mobile-image, img')]
    .find((img) => !contentCol.contains(img) && !img.classList.contains('mobile-only')) || null;

  const content = [];
  const rating = contentCol.querySelector('.rating-container');

  const walk = (parent) => {
    [...parent.children].forEach((child) => {
      if (child === rating) return;
      const tag = child.tagName;
      if (/^H[1-6]$/.test(tag)) {
        const h = document.createElement('h2');
        h.innerHTML = child.innerHTML;
        content.push(tidy(h));
      } else if (tag === 'P') {
        const links = [...child.querySelectorAll(':scope > a')];
        if (links.length && links.every((a) => a.querySelector('img')) && !clean(child.textContent)) {
          // store badges: linked images, one paragraph
          const p = document.createElement('p');
          links.forEach((a, i) => {
            const link = document.createElement('a');
            link.setAttribute('href', a.getAttribute('href') || '');
            link.append(absolutize(a.querySelector('img'), document));
            if (i) p.append(document.createTextNode(' '));
            p.append(link);
          });
          content.push(p);
        } else if (clean(child.textContent)) {
          const p = document.createElement('p');
          p.innerHTML = child.innerHTML;
          content.push(tidy(p));
        }
      } else if (tag === 'DIV') {
        walk(child);
      }
    });
  };
  walk(contentCol);

  if (rating) {
    const icon = rating.querySelector('img.rating-rbc-logo') || rating.querySelector(':scope > img');
    if (icon) content.push(para(document, [icon]));
    const star = rating.querySelector('img.rating-star');
    const scoreEl = rating.querySelector('.rating-score');
    if (scoreEl) {
      const tmp = document.createElement('span');
      tmp.innerHTML = scoreEl.innerHTML;
      tidy(tmp);
      const sups = [...tmp.querySelectorAll('sup')];
      sups.forEach((s) => s.remove());
      const strong = document.createElement('strong');
      strong.textContent = clean(tmp.textContent);
      const nodes = [];
      if (star) nodes.push(star, document.createTextNode(' '));
      nodes.push(strong, ...sups);
      content.push(para(document, nodes));
    }
    const counts = rating.querySelector('.rating-counts');
    if (counts && clean(counts.textContent)) {
      const p = document.createElement('p');
      p.innerHTML = counts.innerHTML;
      content.push(tidy(p));
    }
  }

  const cells = [[phone || '', content]];
  const block = WebImporter.Blocks.createBlock(document, { name: 'Columns (mobile-app)', cells });
  element.replaceWith(block);
}
