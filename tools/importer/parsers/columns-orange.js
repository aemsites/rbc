/* eslint-disable */
/* global WebImporter */
/**
 * Parser for columns-orange. Base: columns (existing block) -> "Columns (orange)" header +
 * "Columns (rules, center)" stats, plus default content (button, modal link).
 * Source: https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html
 *   (#open-an-account > .section-inner > .callout: the account card)
 *
 * Source shape (block-context/product-summary/source.html):
 *   .callout
 *     > .callout-content > .callout-copy > h3 (account name)
 *     > .callout-content > .callout-copy
 *         > .custom-grid-wpr > .grid-one-fifth x5: img (icon), p > span.text-major-sm (title, <br>s), p.text-sm (line)
 *         > p > a.open-bank-account-button (applyUrl pid1=066, "Open Account and Get AirPods 4<sup>1</sup>")
 *         > .view-additional-detail > p > a[href^="/modals/"] (student-offers-modals.js made the
 *           "Discover More Features" button a link to /modals/adv-students-features)
 *
 * Output: the amber account card used on ~15 pages, e.g. /new-to-canada/bank-account-offers and
 * the FR page /fr/comptes-bancaires/etudiants/offres. Columns rows/cells
 * (content/docs/library/blocks/columns.plain.html: one row, one cell per column):
 *   Columns (orange): row 1 = [h3 account name]
 *   Columns (rules, center): row 1 = [p :icon: + h4 title + p line] x5 (one cell per stat)
 *   then default content: p <strong><a>button</a></strong>, p <a>Discover More Features</a>
 * The card sits in a "shadow" section (student-offers-sections.js).
 */
function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

/** innerHTML with <br> -> space, offscreen labels dropped, whitespace collapsed */
function inlineHtml(el, document) {
  const tmp = document.createElement('div');
  tmp.innerHTML = el.innerHTML;
  tmp.querySelectorAll('.offscreen').forEach((n) => n.remove());
  tmp.querySelectorAll('br').forEach((br) => br.replaceWith(document.createTextNode(' ')));
  tmp.querySelectorAll('sup').forEach((sup) => {
    if (!sup.querySelector('*')) sup.textContent = clean(sup.textContent);
  });
  return clean(tmp.innerHTML).replace(/\s+(<sup)/g, '$1');
}

// stat title (EN / FR) -> :icon: token (/icons/ in DA; the dark dollar coin and ATM match live's
// line icons). Order matters: the network stat mentions ATMs (GAB) too.
const ICONS = [
  // \s* because a title's <br> leaves no space in its text ("frais<br>mensuels")
  [/monthly\s*fee|frais\s*mensuels/i, 'dollar-circle-dark'],
  [/debit|débit/i, 'credit-card'],
  [/interac|e-transfer|virement/i, 'mobile'],
  [/network|branch|réseau|succursale/i, 'star'],
  [/atm|gab|frais\s*rbc/i, 'atm-dark'],
];

function para(document, html) {
  const p = document.createElement('p');
  p.innerHTML = html;
  return p;
}

export default function parse(element, { document }) {
  const nodes = [];

  // Columns (orange): one row, one cell
  const name = element.querySelector('.callout-copy > h3, h3');
  if (name) {
    const h3 = document.createElement('h3');
    h3.innerHTML = inlineHtml(name, document);
    nodes.push(WebImporter.Blocks.createBlock(document, { name: 'Columns (orange)', cells: [[h3]] }));
  }

  // Columns (rules, center): one row, one cell per stat
  const row = [];
  element.querySelectorAll('.custom-grid-wpr > div, .grid-one-fifth').forEach((col, i, all) => {
    if ([...all].indexOf(col) !== i) return;
    const paras = [...col.querySelectorAll(':scope > p')].filter((p) => clean(p.textContent));
    if (!paras.length) return;
    const titleEl = paras[0].querySelector('.text-major-sm') || paras[0];
    const titleText = clean(titleEl.textContent);
    const cell = [];
    const icon = (ICONS.find(([re]) => re.test(titleText)) || [])[1];
    if (icon) cell.push(para(document, `:${icon}:`));
    const h4 = document.createElement('h4');
    h4.innerHTML = inlineHtml(titleEl, document);
    cell.push(h4);
    paras.slice(1).forEach((p) => cell.push(para(document, inlineHtml(p, document))));
    row.push(cell);
  });
  if (row.length) nodes.push(WebImporter.Blocks.createBlock(document, { name: 'Columns (rules, center)', cells: [row] }));

  // default content: the button (bold link = primary) and the features modal link
  const cta = element.querySelector('a.open-bank-account-button, a.btn');
  if (cta && clean(cta.textContent)) {
    const a = document.createElement('a');
    a.setAttribute('href', cta.getAttribute('href') || '');
    a.innerHTML = inlineHtml(cta, document);
    const strong = document.createElement('strong');
    strong.append(a);
    const p = document.createElement('p');
    p.append(strong);
    nodes.push(p);
  }
  // /modals/... on EN pages, /fr/modals/... on FR pages
  const more = element.querySelector('.view-additional-detail a[href*="/modals/"]');
  if (more) {
    const a = document.createElement('a');
    a.setAttribute('href', more.getAttribute('href'));
    a.textContent = clean(more.textContent);
    const p = document.createElement('p');
    p.append(a);
    nodes.push(p);
  }

  if (!nodes.length) return;
  element.replaceWith(...nodes);
}
