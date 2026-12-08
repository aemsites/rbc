import { createOptimizedPicture, loadCSS } from '../../scripts/aem.js';
import { decorateIcons } from '../../scripts/scripts.js';
import { createElement, fragment, safeUrl } from '../../utils/dom.js';
import {
  cardStats, isCreditCard, monthlyFees, offerCells, offerLegalPage, rebateFootnotes as rebateNote,
} from '../../utils/products.js';
import { footnoteSup, refIds, stripRefs } from '../../utils/footnotes.js';

loadCSS(`${window.hlx.codeBasePath}/blocks/cards/featured.css`);

function feeBox(product, ph) {
  const [fee] = product.fees;
  if (!fee) return null;
  const sup = (ids) => fragment(footnoteSup(ids, product.productPage));
  const { rebate, rebateFootnotes, after } = monthlyFees(product);
  const afterLine = after && !isCreditCard(product)
    ? createElement('span', {}, [after.displayValue, sup(after.footnotes), ' ', after.label]) : null;
  const rebateLine = rebate && !isCreditCard(product)
    ? createElement('span', {}, [
      `${ph.or || 'or'} ${rebate}`, sup(rebateFootnotes), ' ',
      createElement('span', { class: 'cards-product-rebate-label' }, ph.withTheValueProgram || 'with the Value Program'),
    ])
    : null;
  return createElement('p', { class: 'cards-featured-fee' }, [
    createElement('span', {}, fee.label),
    createElement('strong', {}, [fee.displayValue, sup(fee.footnotes)]),
    afterLine,
    rebateLine,
  ]);
}

// offer cards: "$16.95/mo² or $4/mo with the Value Program³" under the tagline
function offerFee(product, ph) {
  const [fee] = product.fees;
  if (!fee) return null;
  const sup = (ids) => fragment(footnoteSup(ids, product.productPage));
  const per = ph.perMonth || '/mo';
  const { rebate, rebateFootnotes: own } = monthlyFees(product);
  const rebateLine = rebate && !isCreditCard(product)
    ? createElement('span', { class: 'cards-featured-rebate' }, [
      createElement('span', { class: 'cards-product-rebate-label' }, `${ph.or || 'or'} ${rebate}${per} ${ph.withTheValueProgram || 'with the Value Program'}`),
      sup(rebateNote(product, own)),
    ]) : null;
  return createElement('p', { class: 'cards-featured-price' }, [
    createElement('span', {}, [createElement('strong', {}, fee.displayValue), per, sup(fee.footnotes)]),
    rebateLine,
  ]);
}

// the record's offer badge as a pill above the name, without its leading "+"
function offerPill(product) {
  if (!product.offerBadge) return null;
  return createElement('p', { class: 'cards-featured-pill' }, [
    stripRefs(product.offerBadge).replace(/^\+\s*/, ''),
    fragment(footnoteSup(refIds(product.offerBadge), offerLegalPage(product), { plain: true })),
  ]);
}

export function featuredArt(product, label, picture) {
  const art = picture || (product.cardImage
    && createOptimizedPicture(product.cardImage, product.cardImageAlt, false, [{ width: '600' }]));
  if (!art) return null;
  return createElement('div', { class: 'cards-featured-art' }, [
    art,
    label ? createElement('p', { class: 'cards-featured-label' }, label) : null,
  ]);
}

function applyButton(product, ph, cta, ctaText) {
  const href = cta?.getAttribute('href') || product.applyUrl;
  if (!href) return null;
  const fallback = isCreditCard(product) ? ph.applyNow || 'Apply Now' : ph.openAccount || 'Open Account';
  const text = cta?.textContent.trim() || ctaText || fallback;
  return createElement('p', { class: 'button-wrapper' }, createElement('a', { class: 'button primary', href: safeUrl(href) }, text));
}

// an authored offer: its italic underlined label becomes the box's label, the rest its copy
function offerBox([label, ...lines]) {
  const tag = createElement('p', { class: 'offer-label' }, label.textContent.trim());
  return createElement('div', { class: 'cards-featured-offer offer-box' }, [tag, ...lines]);
}

// an authored list takes the record's layout: a leading :icon: token, then the copy
export function iconList(list) {
  list.querySelectorAll(':scope > li').forEach((li) => {
    const only = li.children.length === 1 && li.firstElementChild.tagName === 'P' ? li.firstElementChild : li;
    const icon = only.querySelector(':scope > .icon:first-child');
    icon?.remove();
    li.replaceChildren(...[icon, createElement('span', {}, [...only.childNodes])].filter(Boolean));
  });
  return list;
}

export default function featuredBody(product, ph, highlights, {
  cta, lines = [], list, heading, ctaText, banded = false, offer: showOffer = true, button = true,
  authoredOffer = [], tagline: showTagline = true, pill: asPill = false, more: moreLink, notes = [],
} = {}) {
  if (asPill) loadCSS(`${window.hlx.codeBasePath}/blocks/cards/offer.css`);
  const pill = asPill && showOffer && !authoredOffer.length ? offerPill(product) : null;
  const offer = !asPill && !authoredOffer.length && showOffer && offerCells(product, ph);
  const recordTagline = showTagline && product.tagline ? [createElement('p', {}, product.tagline)] : [];
  const tagline = lines.length ? lines : recordTagline;
  const name = createElement('h3', {}, heading ? fragment(heading.innerHTML) : product.name);
  const external = /^https?:/.test(product.productPage) ? { target: '_blank', rel: 'noopener' } : {};
  const more = isCreditCard(product)
    ? ph.seeAllCardDetails || 'See All Card Details' : ph.viewAccountBenefits || 'View Account Benefits';
  // banded: tagline and name in a coloured band across the top, the fee under it
  let head;
  if (banded) head = [createElement('div', { class: 'cards-featured-band' }, [...tagline, name]), feeBox(product, ph)];
  else if (asPill) {
    head = [pill, name, createElement('div', { class: 'cards-featured-tagline' }, [...tagline, offerFee(product, ph)])];
  } else {
    head = [
      createElement('div', { class: 'cards-featured-head' }, [name, feeBox(product, ph)]),
      createElement('div', { class: 'cards-featured-tagline' }, tagline),
    ];
  }
  const benefits = moreLink
    ? createElement('a', { href: safeUrl(moreLink.getAttribute('href')) }, moreLink.textContent.trim())
    : createElement('a', { href: safeUrl(product.productPage), ...external }, more);
  const body = createElement('div', { class: 'cards-card-body' }, [
    ...head,
    offer ? createElement('div', { class: 'cards-featured-offer offer-box' }, fragment(offer.join(''))) : null,
    authoredOffer.length ? offerBox(authoredOffer) : null,
    list ? iconList(list) : createElement('ul', {}, highlights.map(({ icon, html }) => createElement('li', {}, [
      icon ? createElement('span', { class: `icon icon-${icon}` }) : null,
      createElement('span', {}, fragment(html)),
    ]))),
    createElement('p', { class: 'link-wrapper' }, benefits),
    ...notes.map((note) => { note.classList.add('cards-featured-note'); return note; }),
    cardStats(product, 'cards-featured-stats'),
    button ? applyButton(product, ph, cta, ctaText) : null,
  ]);
  decorateIcons(body);
  return body;
}

/**
 * An authored card (no product) in an offer block takes the offer card's look: art panel, a
 * promo label as the pill and the icon list layout.
 * @param {Element} li The card
 */
export function decorateAuthoredOffer(li) {
  loadCSS(`${window.hlx.codeBasePath}/blocks/cards/offer.css`);
  li.querySelector('.cards-card-image')?.classList.add('cards-featured-art');
  const label = li.querySelector('.cards-card-body > p:first-child:has(> em > u, > u)');
  label?.classList.add('cards-featured-pill');
  label?.querySelector('em, u')?.replaceWith(...label.querySelector('u').childNodes);
  li.querySelectorAll('.cards-card-body > ul').forEach(iconList);
  // two or more lines in a row led by a bold label ("**Purchase Rate** 21.99%") are its figures
  const stat = (p) => p?.matches('p') && p.firstChild?.nodeName === 'STRONG'
    && p.textContent.trim() !== p.firstChild.textContent.trim();
  const lines = [...(li.querySelector('.cards-card-body')?.children || [])];
  lines.filter((p) => stat(p) && !stat(p.previousElementSibling)).forEach((start) => {
    const run = [start];
    for (let n = start.nextElementSibling; stat(n); n = n.nextElementSibling) run.push(n);
    if (run.length < 2) return;
    const figures = run.map((p) => {
      const [term, ...value] = [...p.childNodes];
      const wide = p.querySelector('del, s') ? 'cards-featured-stat-wide' : null;
      return createElement('div', { class: wide }, [
        createElement('dt', {}, term.textContent.trim()), createElement('dd', {}, value),
      ]);
    });
    start.before(createElement('dl', { class: 'cards-featured-stats' }, figures));
    run.forEach((p) => p.remove());
  });
  li.querySelector('.cards-card-body > p:last-child:has(> strong > a:only-child, > a:only-child)')
    ?.classList.add('button-wrapper');
}
