import {
  createElement, fragment, labelKind, safeUrl,
} from '../../utils/dom.js';
import { getProduct, monthlyFees, rebateFootnotes as rebateNote } from '../../utils/products.js';
import { footnoteSup, resolveRefLinks } from '../../utils/footnotes.js';
import fetchLocalPlaceholders from '../../utils/placeholders.js';
import { announceProduct } from '../../utils/product-select.js';

const text = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
// a link's label without an icon added to it (e.g. the external-link icon and its SVG styles)
const label = (a) => {
  if (!a) return '';
  const copy = a.cloneNode(true);
  copy.querySelectorAll('.icon, svg').forEach((n) => n.remove());
  return text(copy);
};
/**
 * Reads the authored rows: an intro row (art + offer | heading + copy), one row per account
 * (product link, its name as a heading, a thumbnail | bundle link | card fee with that
 * account), then the credit card (the row with a picture) and the note (the row without).
 * @param {Element} block The bundle-selector block
 */
export function readBundle(block) {
  const out = {
    intro: null, accounts: [], card: null, note: null,
  };
  [...block.children].forEach((row, i) => {
    const cells = [...row.children];
    const product = cells[0]?.querySelector('a[href*="/products/"]');
    if (product) {
      const others = [...cells[0].children].filter((el) => !el.contains(product) && text(el));
      const name = others.find((el) => el.matches('h1, h2, h3, h4, h5, h6')) || others[0];
      out.accounts.push({
        ref: product.getAttribute('href'),
        name: text(name),
        thumb: cells[0].querySelector('picture, img'),
        cta: cells[1]?.querySelector('a[href]') || null,
        cardFee: cells[2] && text(cells[2]) ? cells[2] : null,
      });
      return;
    }
    if (i === 0) {
      out.intro = cells;
      return;
    }
    const [cell] = cells;
    if (cell?.querySelector('picture, img')) out.card = cell;
    else if (cell && text(cell)) out.note = cell;
  });
  return out;
}

const AMOUNT = /^\s*(\$\s?[\d,.]+|[\d\s,.]+\s?\$)/;

// the authored card lines take the account row's styles: thumbnail + name, then the price
function decorateCard(box) {
  [...box.children].forEach((p) => {
    if (p.querySelector('picture, img') && text(p)) {
      p.classList.add('bundle-selector-name');
      return;
    }
    const first = p.firstChild;
    const match = first?.nodeType === Node.TEXT_NODE && first.textContent.match(AMOUNT);
    if (!match) return;
    p.classList.add('bundle-selector-price');
    first.textContent = first.textContent.slice(match[0].length);
    p.prepend(createElement('span', { class: 'bundle-selector-amount' }, match[1].trim()));
  });
}

// "$85/year" or "85 $ par année" → a large amount and a small unit
function splitUnit(el) {
  const first = el?.firstChild;
  const match = first?.nodeType === Node.TEXT_NODE && first.textContent.match(AMOUNT);
  if (!match) return;
  first.replaceWith(
    createElement('span', { class: 'bundle-selector-amount' }, match[1].trim()),
    createElement('span', { class: 'bundle-selector-unit' }, first.textContent.slice(match[0].length)),
  );
}

// an account's card fee: its bold amount, then the rest of the line as one note
function feeNote(cell) {
  const line = cell.children.length === 1 && cell.firstElementChild.matches('p') ? cell.firstElementChild : cell;
  const nodes = [...line.childNodes];
  const amount = nodes.find((n) => n.nodeType === Node.ELEMENT_NODE && n.matches('strong, b'));
  splitUnit(amount);
  const rest = nodes.filter((n) => n !== amount);
  return createElement('div', { class: 'bundle-selector-card-fee' }, [
    amount, createElement('span', { class: 'bundle-selector-fee-note' }, rest),
  ].filter(Boolean));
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

  const toggles = ready.length > 1;
  const [art, copy] = intro || [];
  const media = createElement('div', { class: 'bundle-selector-media' });
  // with a choice of accounts, a pill over the art names the selected one
  const pill = toggles ? createElement('span', { class: 'bundle-selector-pill' }) : null;
  if (art) {
    const pictures = [...art.querySelectorAll('picture, img:not(picture img)')];
    // two or more pictures stack as cards (the first in front) on a gradient
    const stack = pictures.length > 1;
    if (pictures.length) {
      media.append(createElement('div', { class: `bundle-selector-art${stack ? ' bundle-selector-stack' : ''}` }, [
        stack ? pill : null, ...(stack ? [...pictures].reverse() : pictures.slice(0, 1)),
      ]));
    }
    const offer = offerBox(art);
    if (offer) media.append(offer);
  }
  const group = createElement('div', { class: 'bundle-selector-accounts', role: toggles ? 'group' : null });
  const choices = ready.map(({ product, name, thumb }) => {
    const { regular, rebate, rebateFootnotes } = monthlyFees(product);
    const [fee] = product.fees;
    const per = ph.perMonth || '/mo';
    const attrs = toggles ? { type: 'button', 'aria-pressed': 'false' } : {};
    return createElement(toggles ? 'button' : 'div', { class: 'bundle-selector-choice', ...attrs }, [
      createElement('span', { class: 'bundle-selector-name' }, [
        thumb ? thumb.closest('picture') || thumb : null, name || product.name]),
      regular ? createElement('span', { class: 'bundle-selector-price' }, toggles ? [
        createElement('strong', {}, regular), per, fragment(footnoteSup(fee?.footnotes, product.productPage)),
      ] : [
        createElement('span', { class: 'bundle-selector-amount' }, regular),
        fragment(footnoteSup(fee?.footnotes, product.productPage)), ' ',
        createElement('strong', {}, ph.perMonthLong || '/month'),
      ]) : null,
      rebate ? createElement('span', { class: 'bundle-selector-rebate' }, [
        `${ph.or || 'or'} ${rebate}${per} `, ph.withTheValueProgram || 'with the Value Program',
        fragment(footnoteSup(rebateNote(product, rebateFootnotes), product.productPage)),
      ]) : null,
    ]);
  });
  group.append(...choices);

  const cardBox = card ? createElement('div', { class: 'bundle-selector-card' }, [...card.childNodes]) : null;
  if (cardBox) decorateCard(cardBox);
  const feeNotes = ready.map((a) => (a.cardFee ? feeNote(a.cardFee) : null));
  // each account's fee sits beside the card's struck-out regular fee, under its label
  const regularFee = cardBox?.querySelector('p:has(del, s)');
  if (regularFee) {
    const was = regularFee.querySelector('del, s');
    splitUnit(was);
    regularFee.classList.add('bundle-selector-fee-label');
    regularFee.after(createElement('div', { class: 'bundle-selector-fee-row' }, [
      createElement('p', { class: 'bundle-selector-was' }, was), ...feeNotes.filter(Boolean),
    ]));
  } else feeNotes.filter(Boolean).forEach((n) => cardBox?.append(n));
  const cta = createElement('p', { class: 'button-wrapper' }, createElement('a', { class: 'button primary' }));
  const noteBox = note ? createElement('div', { class: 'bundle-selector-note' }, [...note.childNodes]) : null;

  const select = (index) => {
    if (toggles) choices.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    if (pill) pill.textContent = ready[index].name || ready[index].product.name;
    feeNotes.forEach((n, i) => { if (n) n.style.display = i === index ? '' : 'none'; });
    const { cta: link, product } = ready[index];
    const a = cta.firstElementChild;
    a.href = safeUrl(link?.getAttribute('href') || product.applyUrl);
    a.textContent = label(link) || ph.openAccount || 'Open Account';
  };
  choices.forEach((b, i) => b.addEventListener('click', () => {
    select(i);
    announceProduct(cta.firstElementChild.getAttribute('href'), ready[i].product.path);
  }));
  select(0);

  const panel = createElement('div', { class: 'bundle-selector-panel' }, [
    ...(copy ? [...copy.childNodes] : []),
    group,
    cardBox,
    cta,
    noteBox,
  ]);
  block.replaceChildren(media, panel);
  await resolveRefLinks(block);
}
