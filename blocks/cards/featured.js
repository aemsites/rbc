import { createOptimizedPicture, loadCSS } from '../../scripts/aem.js';
import { decorateIcons } from '../../scripts/scripts.js';
import { createElement, fragment, safeUrl } from '../../utils/dom.js';
import {
  cardStats, isCreditCard, monthlyFees, offerCells, offerLegalPage,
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
function iconList(list) {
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
  authoredOffer = [], tagline: showTagline = true, pill: asPill = false,
} = {}) {
  // offer style: the record's offer badge is a pill above the name instead of an offer box
  const pill = asPill && showOffer && !authoredOffer.length && product.offerBadge
    ? createElement('p', { class: 'cards-featured-pill' }, [
      stripRefs(product.offerBadge).replace(/^\+\s*/, ''),
      fragment(footnoteSup(refIds(product.offerBadge), offerLegalPage(product), { plain: true })),
    ]) : null;
  const offer = !pill && !authoredOffer.length && showOffer && offerCells(product, ph);
  const recordTagline = showTagline && product.tagline ? [createElement('p', {}, product.tagline)] : [];
  const tagline = lines.length ? lines : recordTagline;
  const name = createElement('h3', {}, heading ? fragment(heading.innerHTML) : product.name);
  const external = /^https?:/.test(product.productPage) ? { target: '_blank', rel: 'noopener' } : {};
  const more = isCreditCard(product)
    ? ph.seeAllCardDetails || 'See All Card Details' : ph.viewAccountBenefits || 'View Account Benefits';
  // banded: tagline and name in a coloured band across the top, the fee under it
  const head = banded
    ? [createElement('div', { class: 'cards-featured-band' }, [...tagline, name]), feeBox(product, ph)]
    : [
      createElement('div', { class: 'cards-featured-head' }, [name, feeBox(product, ph)]),
      createElement('div', { class: 'cards-featured-tagline' }, tagline),
    ];
  const body = createElement('div', { class: 'cards-card-body' }, [
    pill,
    ...head,
    offer ? createElement('div', { class: 'cards-featured-offer offer-box' }, fragment(offer.join(''))) : null,
    authoredOffer.length ? offerBox(authoredOffer) : null,
    list ? iconList(list) : createElement('ul', {}, highlights.map(({ icon, html }) => createElement('li', {}, [
      icon ? createElement('span', { class: `icon icon-${icon}` }) : null,
      createElement('span', {}, fragment(html)),
    ]))),
    createElement('p', { class: 'link-wrapper' }, createElement('a', { href: safeUrl(product.productPage), ...external }, more)),
    cardStats(product, 'cards-featured-stats'),
    button ? applyButton(product, ph, cta, ctaText) : null,
  ]);
  decorateIcons(body);
  return body;
}
