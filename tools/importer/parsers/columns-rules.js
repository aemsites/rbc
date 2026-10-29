/* eslint-disable */
/* global WebImporter */
/**
 * Parser for columns-rules. Base: columns (existing block), variant "rules" -> "Columns (rules)".
 * Source: https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html
 *   (section.open-your-rbc-student-account-today .callout)
 *
 * Source shape (block-context/columns-rules/source.html):
 *   .callout > .callout-content
 *     > h2 (section heading - default content, kept before the block)
 *     > .book-appt > .book-appt-col > .col-1 / .col-2 / .col-3
 *         each: img (icon svg), h3, p, [a.standalone-link], [.astore__gplay > a > img (store badges)], [p]
 *   (commented-out "Other Ways to Apply" markup is ignored)
 *
 * Output (content/docs/library/blocks/columns.plain.html, Columns (Rules); sibling page
 * new-bank-accounts-offers-canada uses ":branch:" style icon tokens):
 *   row 1: one cell per column: ":icon:" token, h3, p..., p > a (link), p > a > img (badges)
 *   The section h2 is left in place above the block (authoring-analysis rc14.1).
 */
const PAGE_URL = 'https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html';
// source icon file -> project icon token (authoring-analysis rc14.2)
const ICONS = {
  'icon-calendar': 'calendar',
  'icon-branch': 'branch',
  's-phone-icon': 'mobile',
};

function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function absolutize(img, document) {
  const src = img.getAttribute('src') || '';
  if (!src || /^(https?:|data:|\/|\.\/)/i.test(src)) return img;
  const base = /^https?:/i.test(document.baseURI || '') ? document.baseURI : PAGE_URL;
  try { img.setAttribute('src', new URL(src, base).href); } catch (e) { /* keep as is */ }
  return img;
}

function iconToken(img, index) {
  const name = ((img.getAttribute('src') || '').split('/').pop() || '').split(/[.?#]/)[0].toLowerCase();
  if (ICONS[name]) return ICONS[name];
  // scraped snapshot: hashed local file names - fall back to the column order of the source
  return ['calendar', 'branch', 'mobile'][index] || '';
}

export default function parse(element, { document }) {
  const cols = [...element.querySelectorAll('.book-appt-col > div')];
  const heading = element.querySelector(':scope > .callout-content > h2, h2');
  if (heading && !cols.some((c) => c.contains(heading))) {
    // section heading stays default content above the block
    const h2 = document.createElement('h2');
    h2.innerHTML = clean(heading.innerHTML);
    element.before(h2);
  }

  const row = cols.map((col, index) => {
    const out = [];
    [...col.children].forEach((child) => {
      const tag = child.tagName;
      if (tag === 'IMG') {
        const token = iconToken(child, index);
        if (token) {
          const p = document.createElement('p');
          p.textContent = `:${token}:`;
          out.push(p);
        }
      } else if (/^H[1-6]$/.test(tag)) {
        const h = document.createElement('h3');
        h.innerHTML = clean(child.innerHTML);
        out.push(h);
      } else if (tag === 'P') {
        if (!clean(child.textContent)) return;
        child.querySelectorAll('span.tel-number').forEach((s) => s.replaceWith(...s.childNodes));
        const p = document.createElement('p');
        p.innerHTML = clean(child.innerHTML.replace(/&nbsp;/g, ' '));
        out.push(p);
      } else if (tag === 'A') {
        const p = document.createElement('p');
        const a = document.createElement('a');
        a.setAttribute('href', child.getAttribute('href') || '');
        a.textContent = clean(child.textContent);
        p.append(a);
        out.push(p);
      } else if (tag === 'DIV') {
        const links = [...child.querySelectorAll('a')].filter((a) => a.querySelector('img'));
        if (!links.length) return;
        const p = document.createElement('p');
        links.forEach((a, i) => {
          const link = document.createElement('a');
          link.setAttribute('href', a.getAttribute('href') || '');
          link.append(absolutize(a.querySelector('img'), document));
          if (i) p.append(document.createTextNode(' '));
          p.append(link);
        });
        out.push(p);
      }
    });
    return out;
  });

  const cells = [row];
  const block = WebImporter.Blocks.createBlock(document, { name: 'Columns (rules)', cells });
  element.replaceWith(block);
}
