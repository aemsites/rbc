import { createOptimizedPicture } from '../../scripts/aem.js';
import { decorateIcons } from '../../scripts/scripts.js';
import {
  createElement, fragment, labelKind, safeUrl,
} from '../../utils/dom.js';
import {
  calculatorLink, cardStats, getProduct, isCreditCard, isPrice, modalUrl, monthlyFees, offerCells,
  pickHighlights,
} from '../../utils/products.js';
import fetchLocalPlaceholders from '../../utils/placeholders.js';
import { trackProduct, isProductDetail } from '../../scripts/ecommerce-analytics.js';
import { expandRefs, footnoteSup, resolveRefLinks } from '../../utils/footnotes.js';

const button = (text, href) => createElement('p', { class: 'button-wrapper' }, createElement('a', { class: 'button primary', href: safeUrl(href) }, text));

function featureList(rows) {
  return createElement('ul', { class: 'product-summary-features' }, rows.map((row) => createElement('li', {}, [...row.firstElementChild.childNodes])));
}

// more: features after the first three fold behind a "View More Top Benefits" toggle
function foldedFeatures(rows, ph) {
  return [
    featureList(rows.slice(0, 3)),
    createElement('details', { class: 'product-summary-more-benefits' }, [
      createElement('summary', {}, ph.viewMoreTopBenefits || 'View More Top Benefits'),
      featureList(rows.slice(3)),
    ]),
  ];
}

function accountPrice(product, ph) {
  const {
    regular, rebate, regularFootnotes, rebateFootnotes,
  } = monthlyFees(product);
  const per = ph.perMonth || '/mo';
  const sup = (value) => fragment(footnoteSup(value, product.productPage));
  const valueProgram = ph.withTheValueProgram || 'with the Value Program';
  const rebateLine = rebate ? createElement('p', { class: 'product-summary-rebate' }, [
    `${ph.or || 'or'} ${rebate}${per} `,
    calculatorLink(product, valueProgram) || valueProgram,
    sup(rebateFootnotes),
  ]) : null;
  return createElement('div', { class: 'product-summary-price' }, [
    createElement('p', {}, [createElement('strong', {}, regular), isPrice(regular) ? per : '', sup(regularFootnotes)]),
    rebateLine,
  ]);
}

function accountSummary(product, ph, features, moreUrl, showButton) {
  return [
    createElement('div', { class: 'product-summary-head' }, [
      createElement('h2', {}, product.name),
      accountPrice(product, ph),
    ]),
    featureList(features),
    showButton ? button(ph.openAccount || 'Open Account', product.applyUrl) : null,
    createElement('p', { class: 'product-summary-more link-wrapper' }, createElement('a', { href: moreUrl || safeUrl(product.productPage) }, ph.viewMoreAccountBenefits || 'View More Account Benefits')),
  ];
}

// credit card, or an account given a picture: name, price, benefits beside the art and its offer
function richSummary(product, ph, features, background, options) {
  const {
    cta, authoredOffer, button: showButton, fold, label,
    tagline = product.tagline, name = product.name,
  } = options;
  const card = isCreditCard(product);
  const [fee] = product.fees;
  const ctaText = cta?.textContent.trim();
  const ctaHref = cta?.getAttribute('href') || product.applyUrl;
  const folded = fold && features.length > 3;
  const authored = folded ? foldedFeatures(features, ph) : featureList(features);
  const highlights = features.length ? authored : createElement(
    'ul',
    { class: 'product-summary-features' },
    pickHighlights(product).map((h) => createElement('li', {}, [
      h.icon ? createElement('span', { class: `icon icon-${h.icon}` }) : null,
      createElement('p', {}, fragment(expandRefs(h.text, product.productPage))),
    ])),
  );
  // an account's picture already shows what the offer is for
  const offer = !authoredOffer && offerCells(card || !background ? product : { ...product, offerImage: '' }, ph, { disclose: true });
  const external = /^https?:/.test(product.productPage) ? { target: '_blank', rel: 'noopener' } : {};
  const body = createElement('div', { class: 'product-summary-body' }, [
    createElement('div', { class: 'product-summary-head' }, [
      createElement('h2', {}, name),
      tagline ? createElement('p', {}, createElement('strong', {}, tagline)) : null,
    ]),
    card && fee ? createElement('p', { class: 'product-summary-fee' }, [
      createElement('span', {}, fee.label),
      createElement('strong', {}, [fee.displayValue, fragment(footnoteSup(fee.footnotes, product.productPage))]),
    ]) : null,
    card ? cardStats(product, 'product-summary-stats') : accountPrice(product, ph),
    card && product.note ? createElement('p', { class: 'product-summary-note' }, fragment(expandRefs(product.note, product.productPage))) : null,
    ...[highlights].flat(),
    showButton && card && ctaHref ? button(ctaText || ph.applyNow || 'Apply Now', ctaHref) : null,
    card ? createElement('p', { class: 'product-summary-more link-wrapper' }, createElement('a', { href: safeUrl(product.productPage), ...external }, ph.seeAllCardDetails || 'See All Card Details')) : null,
    showButton && !card && ctaHref ? button(ctaText || ph.openAccount || 'Open Account', ctaHref) : null,
  ]);
  // a card's picture sits behind its card art; an account's picture is the art itself
  const art = createElement('div', { class: 'product-summary-art' }, [
    card && background ? createElement('div', { class: 'product-summary-background' }, background) : null,
    card && product.cardImage ? createOptimizedPicture(product.cardImage, product.cardImageAlt, false, [{ width: '750' }]) : null,
    !card ? background : null,
    !card && label ? createElement('p', { class: 'product-summary-label' }, label) : null,
    offer ? createElement('div', { class: 'product-summary-offer offer-box' }, fragment(offer.join(''))) : null,
    authoredOffer ? createElement('div', { class: 'product-summary-offer offer-box' }, [
      createElement('p', { class: 'offer-label' }, authoredOffer.firstElementChild.textContent.trim()),
      ...[...authoredOffer.children].slice(1),
    ]) : null,
  ]);
  decorateIcons(body);
  return [body, art];
}

// first row links a /products/ record, optionally beside a /modals/ link for the benefits link;
// a row holding only a picture sits behind the card art, and the remaining rows are the features
export default async function decorate(block) {
  const [first, ...rows] = [...block.children];
  const link = first?.querySelector('a[href*="/products/"]');
  if (!link) return;
  const [product, ph] = await Promise.all([getProduct(link.getAttribute('href')), fetchLocalPlaceholders()]);
  if (!product) return;

  // the art row: a picture, and optionally the category label shown under it
  const isBackground = (row) => row.querySelector('picture, img') && !row.querySelector('h1, h2, h3, h4, h5, h6');
  const artRow = rows.find(isBackground);
  const background = artRow?.querySelector('picture, img');
  // beside the product link, a heading renames the account and a line replaces its tagline
  const name = first.querySelector('h1, h2, h3, h4, h5, h6')?.textContent.trim();
  const tagline = [...first.querySelectorAll('p')].find((p) => !p.querySelector('a') && p.textContent.trim())
    ?.textContent.trim();
  // a row holding only a bold link sets the account's button label
  const isCta = (row) => row.querySelector('a.button, strong > a')
    && row.textContent.trim() === row.querySelector('a').textContent.trim();
  const ctaLink = rows.find(isCta)?.querySelector('a');
  // a row opening with an italic underlined label is the page's own offer, replacing the record's
  const isOffer = (row) => labelKind(row.firstElementChild?.firstElementChild || row) === 'promo';
  const offerRow = rows.find(isOffer);
  const features = rows.filter((row) => !isBackground(row) && !isCta(row) && row !== offerRow);
  const card = isCreditCard(product);
  const rich = card || Boolean(background);
  const showButton = !block.classList.contains('no-cta');
  block.classList.toggle('credit-card', card);
  block.classList.toggle('rich', rich);
  const moreUrl = modalUrl(first.querySelector('a[href*="/modals/"]')?.getAttribute('href'));
  block.replaceChildren(...(rich
    ? richSummary(product, ph, features, background, {
      cta: ctaLink,
      authoredOffer: offerRow?.firstElementChild,
      button: showButton,
      tagline: tagline ?? product.tagline,
      name,
      label: artRow?.textContent.trim() || product.categoryLabel,
      fold: block.classList.contains('more'),
    })
    : accountSummary(product, ph, features, moreUrl, showButton)).filter(Boolean));
  await resolveRefLinks(block);
  trackProduct(block, product, {
    detail: isProductDetail() && !document.querySelector('main .product-rail'),
  });
}
