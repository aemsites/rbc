import { escapeHtml } from '../../utils/dom.js';

const p = (html) => `<p>${html}</p>`;
const row = (cells) => `<div>${cells.map((cell) => `<div>${cell}</div>`).join('')}</div>`;
const url = (value) => (/^(https?:\/\/|\/(?!\/))/.test(value.trim()) ? escapeHtml(value.trim()) : '');
const ids = (value) => String(value || '').split(',').map((id) => id.trim()).filter(Boolean);
const REF = /\[\[([^\]]+)\]\]/g;
const cites = (text, id) => [...String(text || '').matchAll(REF)].some(([, list]) => ids(list).includes(id));
const strip = (text) => String(text || '').replace(REF, '').trim();

function links(list = []) {
  return list.filter((link) => link.label?.trim() && url(link.url || ''))
    .map((link) => p(`<a href="${url(link.url)}">${escapeHtml(link.label.trim())}</a>`)).join('');
}

// text with legal refs: ids become markers the block numbers per page (adjacent ones share
// a superscript); a legal row without ids ('#label') is cited by its label
function rich(segments = []) {
  let html = '';
  let pending = [];
  const flush = () => {
    if (pending.length) html += `[[${pending.map(escapeHtml).join(', ')}]]`;
    pending = [];
  };
  segments.forEach(({ text, ref, label }) => {
    if (ref && !ref.startsWith('#')) {
      pending.push(ref);
      return;
    }
    flush();
    html += ref ? `<sup>${escapeHtml(label)}</sup>` : escapeHtml(text);
  });
  flush();
  return html.trim();
}

const richLines = (list = []) => list.map(rich).filter(Boolean);

// cell 1 order matters: the block reads text above the link as the eyebrow, below it the tagline
function productRow(card) {
  const list = richLines(card.list);
  const image = card.image && url(card.image);
  const first = [
    card.eyebrow && p(escapeHtml(card.eyebrow)),
    p(`<a href="${escapeHtml(card.path)}">${escapeHtml(card.path)}</a>`),
    card.name && `<h3>${escapeHtml(card.name)}</h3>`,
    image && p(`<img src="${image}" alt="">`),
    card.tagline && p(escapeHtml(card.tagline)),
    list.length && `<ul>${list.map((item) => `<li>${item}</li>`).join('')}</ul>`,
    links(card.links),
  ].filter(Boolean).join('');
  const flags = [...(card.keys || []), ...(card.noOffer ? ['no-offer'] : [])].join(', ');
  const notes = richLines(card.notes).map(p).join('');
  const cells = [first, flags && p(flags), notes && notes];
  while (cells.length > 1 && !cells.at(-1)) cells.pop();
  return row(cells.map((cell) => cell || ''));
}

/**
 * The cards (product) block as EDS markup.
 * @param {object} settings variant, modifiers, cta, category, cards
 * @returns {string} block html
 */
export function cardsBlock({
  variant = '', modifiers = [], cta = '', category = '', cards = [],
}) {
  const classes = ['cards', 'product', variant, ...modifiers].filter(Boolean).join(' ');
  const rows = category ? [row([p('category'), p(escapeHtml(category))])] : cards.map(productRow);
  if (cta.trim()) rows.push(row([p('cta'), p(escapeHtml(cta.trim()))]));
  return `<div class="${classes}">${rows.join('')}</div>`;
}

/**
 * The block as the table the DA library inserts, so the editor parses it as a block.
 * @param {string} html block html from cardsBlock
 * @returns {string} table html
 */
export function blockTable(html) {
  const block = new DOMParser().parseFromString(html, 'text/html').body.firstElementChild;
  const [name, ...variants] = block.className.split(' ');
  const rows = [...block.children];
  const cols = Math.max(1, ...rows.map((r) => r.children.length));
  const span = (n) => (n > 1 ? ` colspan="${n}"` : '');
  const head = `<tr><td${span(cols)}>${name}${variants.length ? ` (${variants.join(', ')})` : ''}</td></tr>`;
  const body = rows.map((r) => {
    const cells = [...r.children];
    return `<tr>${cells.map((cell, i) => {
      const last = i === cells.length - 1 && cells.length < cols;
      return `<td${last ? span(cols - i) : ''}>${cell.innerHTML}</td>`;
    }).join('')}</tr>`;
  }).join('');
  return `<table border="1">${head}${body}</table>`;
}

const parse = (html) => new DOMParser().parseFromString(html, 'text/html');

/**
 * A page's legal lists, read from its DA source.
 * @param {string} html DA source html
 * @returns {Array<{tab: string, html: string}>} each disclaimers block and its section's tab
 */
export function legalLists(html) {
  return [...parse(html).querySelectorAll('.disclaimers')].map((block) => {
    const meta = [...(block.parentElement.querySelectorAll(':scope > .section-metadata > div') || [])]
      .find((r) => r.firstElementChild?.textContent.trim().toLowerCase() === 'tab');
    return { tab: meta?.lastElementChild.textContent.trim() || '', html: block.outerHTML };
  });
}

/**
 * A legal list's rows, for citing them from authored text.
 * @param {string} html a disclaimers block
 * @returns {Array<{label: string, text: string, ids: string[]}>} its rows
 */
export function legalOptions(html) {
  return [...parse(html).querySelectorAll('.disclaimers > div')].map((r) => ({
    label: r.children[0]?.textContent.trim() || '',
    text: r.children[1]?.textContent.trim() || '',
    ids: ids(r.children[2]?.textContent),
  })).filter((option) => option.label && option.text);
}

/**
 * The legal row on a page that lists an id.
 * @param {string} html DA source html
 * @param {string} id legal id
 * @returns {{label: string, html: string, text: string}|null} the row
 */
export function legalRow(html, id) {
  const match = [...parse(html).querySelectorAll('.disclaimers > div')]
    .find((r) => ids(r.children[2]?.textContent).includes(id));
  if (!match) return null;
  const [label, text] = match.children;
  return {
    label: label.textContent.trim(), html: text.innerHTML.trim(), text: text.textContent.trim(),
  };
}

/**
 * The parts of a product record that cite a legal id.
 * @param {object} product normalized record from utils/products.js
 * @param {string} id legal id
 * @returns {string[]} readable part names
 */
export function citingParts(product, id) {
  return [
    ...(product.highlights || []).filter((h) => cites(h.text, id)).map((h) => `highlight "${strip(h.text)}"`),
    ...(product.fees || [])
      .filter((f) => [f.footnotes, f.cardFootnotes].some((v) => ids(v).includes(id)))
      .map((f) => `fee "${strip(f.label)}"`),
    ...(cites(product.offerBadge, id) ? ['offer badge'] : []),
    ...(cites(product.offerCaption, id) ? ['offer caption'] : []),
    ...(cites(product.note, id) ? ['note'] : []),
    ...(cites(product.rateLabel, id) ? ['rate'] : []),
  ];
}
