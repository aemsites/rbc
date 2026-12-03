import {
  createElement, fragment, labelKind, safeUrl,
} from '../../utils/dom.js';
import { getProduct, monthlyFees } from '../../utils/products.js';
import { footnoteSup } from '../../utils/footnotes.js';
import fetchLocalPlaceholders from '../../utils/placeholders.js';

const text = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
// a link's label without an icon added to it (e.g. the external-link icon and its SVG styles)
const label = (a) => {
  if (!a) return '';
  const copy = a.cloneNode(true);
  copy.querySelectorAll('.icon, svg').forEach((n) => n.remove());
  return text(copy);
};
const KEYS = ['card', 'note'];

/**
 * Reads the authored rows: an intro row (art + offer | heading + copy), one row per account
 * (product link | bundle CTA link | card fee with that account), then `card | …` and
 * `note | …` rows.
 * @param {Element} block The bundle-selector block
 */
export function readBundle(block) {
  const out = {
    intro: null, accounts: [], card: null, note: null,
  };
  [...block.children].forEach((row, i) => {
    const cells = [...row.children];
    const key = text(cells[0]).toLowerCase();
    if (cells.length >= 2 && KEYS.includes(key)) {
      [, out[key]] = cells;
      return;
    }
    const product = cells[0]?.querySelector('a[href*="/products/"]');
    if (product && text(product.parentElement) === text(product)) {
      out.accounts.push({
        ref: product.getAttribute('href'),
        cta: cells[1]?.querySelector('a[href]') || null,
        cardFee: cells[2] && text(cells[2]) ? cells[2] : null,
      });
      return;
    }
    if (i === 0 && !out.intro) out.intro = cells;
  });
  return out;
}

function offerBox(cell) {
  const lines = [...cell.children].filter((el) => !el.querySelector('picture, img') || text(el));
  const at = lines.findIndex((el) => labelKind(el) === 'promo');
  if (at < 0) return null;
  const box = createElement('div', { class: 'bundle-selector-offer offer-box' });
  lines[at].className = 'offer-label';
  box.append(...lines.slice(at));
  return box;
}

export default async function decorate(block) {
  const {
    intro, accounts, card, note,
  } = readBundle(block);
  if (!accounts.length) return;
  const ph = await fetchLocalPlaceholders();
  const products = await Promise.all(accounts.map((a) => getProduct(a.ref)));
  const ready = accounts.map((a, i) => ({ ...a, product: products[i] })).filter((a) => a.product);
  if (!ready.length) return;

  const [art, copy] = intro || [];
  const media = createElement('div', { class: 'bundle-selector-media' });
  if (art) {
    const picture = art.querySelector('picture, img');
    if (picture) media.append(createElement('div', { class: 'bundle-selector-art' }, picture.closest('picture') || picture));
    const offer = offerBox(art);
    if (offer) media.append(offer);
  }

  const toggles = ready.length > 1;
  const group = createElement('div', { class: 'bundle-selector-accounts', role: toggles ? 'group' : null });
  const choices = ready.map(({ product }) => {
    const { regular, rebate, rebateFootnotes } = monthlyFees(product);
    const [fee] = product.fees;
    const per = ph.perMonth || '/mo';
    const attrs = toggles ? { type: 'button', 'aria-pressed': 'false' } : {};
    return createElement(toggles ? 'button' : 'div', { class: 'bundle-selector-choice', ...attrs }, [
      createElement('span', { class: 'bundle-selector-name' }, product.name),
      regular ? createElement('span', { class: 'bundle-selector-price' }, [
        createElement('strong', {}, regular), per, fragment(footnoteSup(fee?.footnotes, product.productPage)),
      ]) : null,
      rebate ? createElement('span', { class: 'bundle-selector-rebate' }, [
        `${ph.or || 'or'} ${rebate}${per} `, ph.withTheValueProgram || 'with the Value Program',
        fragment(footnoteSup(rebateFootnotes, product.productPage)),
      ]) : null,
    ]);
  });
  group.append(...choices);

  const cardBox = card ? createElement('div', { class: 'bundle-selector-card' }, [...card.childNodes]) : null;
  const feeNotes = ready.map((a) => (a.cardFee ? createElement('div', { class: 'bundle-selector-card-fee' }, [...a.cardFee.childNodes]) : null));
  feeNotes.forEach((n) => { if (n) { n.hidden = true; cardBox?.append(n); } });
  const cta = createElement('p', { class: 'button-wrapper' }, createElement('a', { class: 'button primary' }));
  const noteBox = note ? createElement('div', { class: 'bundle-selector-note' }, [...note.childNodes]) : null;

  const select = (index) => {
    if (toggles) choices.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    feeNotes.forEach((n, i) => { if (n) n.hidden = i !== index; });
    const { cta: link, product } = ready[index];
    const a = cta.firstElementChild;
    a.href = safeUrl(link?.getAttribute('href') || product.applyUrl);
    a.textContent = label(link) || ph.openAccount || 'Open Account';
  };
  choices.forEach((b, i) => b.addEventListener('click', () => select(i)));
  select(0);

  const panel = createElement('div', { class: 'bundle-selector-panel' }, [
    ...(copy ? [...copy.childNodes] : []),
    group,
    cardBox,
    cta,
    noteBox,
  ]);
  block.replaceChildren(media, panel);
}
