import {
  createOptimizedPicture, readBlockConfig, toCamelCase, toClassName,
} from '../../scripts/aem.js';
import {
  createElement, escapeHtml, labelKind, safeUrl,
} from '../../utils/dom.js';
import {
  footnoteSup, expandRefs, stripRefs, refIds, resolveRefLinks,
} from '../../utils/footnotes.js';
import {
  getProduct, getProducts, monthlyFees, pickHighlights, keyList, offerLegalPage, isPrice, zeroPrice,
} from '../../utils/products.js';
import fetchLocalPlaceholders from '../../utils/placeholders.js';
import { trackProduct, trackPromotion } from '../../scripts/ecommerce-analytics.js';
import { rateSpan } from '../../utils/rates.js';
import decorateTile, { tileWords } from './tiles.js';

function button(text, href, kind) {
  return `<p class="button-wrapper"><a class="button ${kind}" href="${safeUrl(href)}">${escapeHtml(text)}</a></p>`;
}

function claim(text, href, page) {
  if (!href) return expandRefs(escapeHtml(text), page);
  const link = (copy) => `<a href="${safeUrl(href)}">${escapeHtml(copy)}</a>`;
  const end = text.lastIndexOf(']]');
  if (end < 0) return link(text);
  const [, lead, tail] = text.slice(end + 2).match(/^([^\w$]*)([\s\S]*)$/);
  if (!tail) return `${link(stripRefs(text))}${footnoteSup(refIds(text), page)}`;
  return `${expandRefs(escapeHtml(text.slice(0, end + 2)), page)}${escapeHtml(lead)}${link(tail)}`;
}

function offerLink(product, text) {
  return product.offerDetailsUrl ? `<a href="${safeUrl(product.offerDetailsUrl)}" target="_blank" rel="noopener">${escapeHtml(text)}</a>` : escapeHtml(text);
}

function priceLine(product, ph) {
  const {
    regular, rebate, regularFootnotes, rebateFootnotes,
  } = monthlyFees(product);
  if (!regular) return '';
  const per = (value) => (isPrice(value) ? escapeHtml(ph.perMonth || '/mo') : '');
  const sup = (value) => footnoteSup(value, product.productPage);
  const price = product.fees[0]?.amount === 0 && !isPrice(regular) ? zeroPrice() : regular;
  const amount = (value, footnotes) => `<span class="cards-product-amount"><strong>${escapeHtml(value)}</strong>${per(value)}${sup(footnotes)}</span>`;
  if (!rebate) return `<p class="cards-product-price">${amount(price, regularFootnotes)}</p>`;
  return `<p class="cards-product-price cards-product-price-split">${amount(price, regularFootnotes)}
    <em class="cards-product-or">${escapeHtml(ph.or || 'or')}</em>
    <span class="cards-product-rebate">${amount(rebate, rebateFootnotes)}
    <span class="cards-product-rebate-label">${escapeHtml(ph.withTheValueProgram || 'with the Value Program')}</span></span></p>`;
}

function waiverLines(product, ph, all) {
  if (product.variantOf) return '';
  const variants = all.filter((p) => p.variantOf === product.productCode
    && p.productPage !== product.productPage && p.fees.length);
  if (!variants.length) return '';
  const per = (value) => (isPrice(value) ? escapeHtml(ph.perMonth || '/mo') : '');
  return `<ul class="cards-product-waivers">${variants.map((variant) => {
    const { fees: [fee], productPage, persona } = variant;
    const label = ph[toCamelCase(`waiver-${persona}`)] || fee.label;
    const badge = variant.offerBadge
      ? `<p class="cards-product-waiver-offer">${offerLink(variant, stripRefs(variant.offerBadge))}${footnoteSup(refIds(variant.offerBadge), offerLegalPage(variant))}</p>` : '';
    return `<li>
      <p class="cards-product-waiver-name"><a href="${safeUrl(productPage)}">${escapeHtml(label)}</a>${footnoteSup(fee.footnotes, productPage)}</p>
      ${badge}<p class="cards-product-amount"><strong>${escapeHtml(fee.displayValue)}</strong>${per(fee.displayValue)}</p></li>`;
  }).join('')}</ul>`;
}

function cardLabel(product, ph, label) {
  if (label === 'none') return '';
  return `<p>${escapeHtml(ph[toCamelCase(`category-${product.category}`)] || product.categoryLabel)}</p>`;
}

function productBody(product, ph, variant, keys = [], options = {}) {
  const page = product.productPage;
  const cta = options.cta || ph.openAccount || 'Open Account';
  const sup = (value) => footnoteSup(value, page);
  const showRate = product.rateFallbackValue && (!keys.length || keys.includes('rate'));
  const rate = showRate
    ? `<li>${expandRefs(escapeHtml(product.rateLabel), page)}: ${product.rateRateCode ? rateSpan(product.rateRateCode, product.rateFallbackValue) : escapeHtml(product.rateFallbackValue)}</li>` : '';
  const highlights = pickHighlights(product, keys.filter((k) => k !== 'rate'))
    .map((h) => `<li>${claim(h.text, h.url, page)}</li>`).join('') + rate;
  const note = product.note ? `<p class="cards-product-note">${expandRefs(escapeHtml(product.note), page)}</p>` : '';
  const [fee] = product.fees;
  const feeSup = sup(fee?.footnotes);
  const name = escapeHtml(product.name);
  const productLink = safeUrl(product.productPage);
  if (variant === 'compact') {
    return `<h3>${name}</h3><p class="cards-product-price">${escapeHtml(fee?.label)} <span class="cards-product-amount"><strong>${escapeHtml(fee?.displayValue)}</strong>${feeSup}</span></p>
      <p class="link-wrapper"><a href="${productLink}">${escapeHtml(ph.viewAccount || 'View Account')}</a></p>`;
  }
  if (variant === 'picture') {
    const pricing = monthlyFees(product).rebate ? priceLine(product, ph)
      : `<p>${escapeHtml(ph.monthlyFee || 'Monthly Fee')}: ${escapeHtml(fee?.displayValue)}${feeSup}</p>`;
    return `${cardLabel(product, ph, options.label)}<h3><a href="${productLink}">${name}</a></h3>
      ${pricing}${note}<ul>${highlights}</ul>
      <p class="button-wrapper"><a class="button primary" href="${productLink}">${escapeHtml(ph.learnMore || 'Learn More')}</a>${product.applyUrl ? ` <a class="button secondary" href="${safeUrl(product.applyUrl)}">${escapeHtml(cta)}</a>` : ''}</p>`;
  }
  const offerPage = offerLegalPage(product);
  const badge = product.offerBadge
    ? `<p class="cards-product-badge"><em>${offerLink(product, stripRefs(product.offerBadge))}${footnoteSup(refIds(product.offerBadge), offerPage)}</em></p>` : '';
  const caption = product.offerBadge && product.offerCaption
    ? `<p class="cards-product-caption"><em>${expandRefs(escapeHtml(product.offerCaption), offerPage)}</em></p>` : '';
  return `${cardLabel(product, ph, options.label)}<h3>${name}</h3><p>${escapeHtml(product.tagline)}</p><ul>${highlights}</ul>
    ${waiverLines(product, ph, options.all || [])}${badge}${caption}${priceLine(product, ph)}${note}
    ${product.applyUrl ? button(cta, product.applyUrl, 'primary') : ''}
    <p class="link-wrapper"><a href="${productLink}">${escapeHtml(ph.viewMoreAccountBenefits || 'View More Account Benefits')}</a></p>`;
}

const CONFIG_KEYS = ['category', 'persona', 'cta'];
const words = (value) => String(value || '').split(',').map((v) => v.trim().toLowerCase()).filter(Boolean);

async function expandFilterRows(anchor, config) {
  const category = words(config.category);
  const persona = words(config.persona);
  if (!category.length && !persona.length) return;
  const wanted = (p) => (!category.length || category.includes(p.category))
    && (persona.length ? persona.includes(p.persona) : !p.variantOf);
  const products = (await getProducts()).filter(wanted);
  anchor.before(...products.map((p) => {
    const row = document.createElement('div');
    row.innerHTML = `<div><a href="${safeUrl(p.path)}">${escapeHtml(p.path)}</a></div>`;
    return row;
  }));
}

async function renderProductRows(block) {
  const records = new Map();
  const config = readBlockConfig(block);
  const settings = [...block.children].filter((row) => row.children.length === 2
    && CONFIG_KEYS.includes(toClassName(row.firstElementChild.textContent)));
  if (settings.length) await expandFilterRows(settings[0], config);
  settings.forEach((row) => row.remove());
  const options = {
    cta: config.cta,
    label: block.classList.contains('no-label') ? 'none' : undefined,
    all: await getProducts(),
  };
  const rows = [...block.children].filter((row) => {
    const a = row.firstElementChild?.querySelector('a[href*="/products/"]');
    const alone = a?.parentElement.textContent.trim() === a?.textContent.trim();
    return a && alone && row.children.length <= 2;
  });
  if (!rows.length) return records;
  const ph = await fetchLocalPlaceholders();
  const variant = ['compact', 'picture', 'featured'].find((word) => block.classList.contains(word));
  const featured = variant === 'featured' && await import('./featured.js');
  await Promise.all(rows.map(async (row) => {
    const link = row.querySelector('a');
    const product = await getProduct(link.getAttribute('href'));
    if (!product) { row.remove(); return; }
    records.set(row, { product });
    if (featured) {
      const highlights = pickHighlights(product, keyList(row.children[1]))
        .map((h) => ({ icon: h.icon, html: claim(h.text, h.url, product.productPage) }));
      const label = options.label === 'none' ? '' : product.categoryLabel;
      const { picture, cta, lines } = featured.rowExtras(row.firstElementChild, link);
      const banded = block.classList.contains('banded');
      const body = featured.default(product, ph, highlights, {
        cta,
        lines,
        ctaText: options.cta,
        banded,
        offer: !block.classList.contains('no-offer'),
        button: !block.classList.contains('no-cta'),
      });
      const art = banded ? null : featured.featuredArt(product, label, picture);
      row.replaceChildren(...[art, body].filter(Boolean));
      return;
    }
    const body = document.createElement('div');
    body.innerHTML = productBody(product, ph, variant, keyList(row.children[1]), options);
    records.set(row, { product, badge: body.querySelector('p.cards-product-badge') });
    if (variant !== 'compact') body.dataset.category = product.category;
    row.replaceChildren(body);
    if (variant === 'picture' && product.image) {
      const image = document.createElement('div');
      image.append(createOptimizedPicture(product.image, product.imageAlt));
      row.append(image);
    }
  }));
  await resolveRefLinks(block);
  return records;
}

function decorateProduct(li) {
  const body = li.querySelector('.cards-card-body');
  const heading = body?.querySelector('.cards-card-title');
  if (!heading) return;

  const category = heading.previousElementSibling;
  const tagline = heading.nextElementSibling;
  const head = document.createElement('div');
  head.className = 'cards-product-head';
  head.append(heading);
  if (tagline?.tagName === 'P' && !tagline.querySelector('a, strong, em, picture')) head.append(tagline);
  body.prepend(head);

  if (category?.tagName === 'P' && !category.querySelector('a, picture')) {
    li.dataset.category = toClassName(category.textContent);
    head.dataset.category = category.textContent.trim();
    category.className = 'cards-product-category';
    head.after(category);
  }
  if (body.dataset.category) li.dataset.category = body.dataset.category;

  body.querySelectorAll(':scope > p').forEach((p) => {
    const strong = p.querySelector(':scope > strong');
    const last = p.lastElementChild?.textContent.trim();
    const endsInValue = strong && p.textContent.trim().endsWith(last);
    if (strong && (/\d/.test(p.textContent) || endsInValue)) p.classList.add('cards-product-price');
    else if (p.children.length === 1 && p.firstElementChild.tagName === 'EM' && !p.className) p.classList.add('cards-product-badge');
  });
}

function linkCalculator(li, product) {
  const label = li.querySelector('.cards-product-rebate-label');
  if (!label) return;
  const path = product.calculatorUrl?.trim();
  if (!path) return;
  if (!/^\/(?:fr\/|sc\/|tc\/)?modals\/[^\s?#]+$/.test(path)) {
    // eslint-disable-next-line no-console
    console.warn(`cards: invalid calculatorUrl on ${product.path}`);
    return;
  }
  label.replaceChildren(createElement('a', {
    class: 'link cards-product-calculator',
    href: path,
    'aria-haspopup': 'dialog',
  }, label.textContent));
}

// a third cell holding only a colour paints the image cell with it
let detailCount = 0;

function decorateDetail(li, detail, ph) {
  detailCount += 1;
  detail.className = 'cards-card-detail';
  detail.id = `cards-card-detail-${detailCount}`;
  detail.hidden = true;
  const heading = li.querySelector('h2, h3, h4, h5, h6');
  const title = document.createElement('p');
  title.className = 'cards-card-detail-title';
  title.textContent = heading?.textContent || '';
  const icon = li.querySelector('.cards-card-image')?.cloneNode(true);
  const iconButton = (className, label) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = className;
    el.setAttribute('aria-label', `${label}: ${title.textContent}`);
    return el;
  };
  const open = iconButton('cards-card-open', ph.showDetails || 'Show details');
  const close = iconButton('cards-card-close', ph.close || 'Close');
  open.setAttribute('aria-expanded', 'false');
  open.setAttribute('aria-controls', detail.id);
  detail.prepend(...[close, icon, title].filter(Boolean));
  const toggle = (show) => {
    detail.hidden = !show;
    open.setAttribute('aria-expanded', show);
    (show ? close : open).focus();
  };
  open.addEventListener('click', () => toggle(true));
  close.addEventListener('click', () => toggle(false));
  detail.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
  li.append(open, detail);
}

export default async function decorate(block) {
  if (block.classList.contains('tinted-alternate')) block.classList.add('tinted');
  const records = block.classList.contains('product') ? await renderProductRows(block) : new Map();
  const products = new Map();
  const expandable = block.classList.contains('expandable');
  const ph = expandable ? await fetchLocalPlaceholders() : {};
  const ul = document.createElement('ul');
  [...block.children].forEach((row) => {
    const li = document.createElement('li');
    if (records.has(row)) products.set(li, records.get(row));
    while (row.firstElementChild) li.append(row.firstElementChild);
    const detail = expandable && li.children.length > 2 ? li.lastElementChild : null;
    detail?.remove();
    if (block.classList.contains('tile')) {
      decorateTile(li, tileWords(block));
      ul.append(li);
      return;
    }
    [...li.children].filter((div) => !div.className).forEach((div) => {
      const media = div.querySelector('picture, img, .icon');
      const copy = div.textContent.replace(media?.textContent || '', '').trim();
      const only = div.children.length === 1 && media && !copy;
      div.className = only ? 'cards-card-image' : 'cards-card-body';
    });
    if (detail) decorateDetail(li, detail, ph);
    ul.append(li);
  });
  ul.querySelectorAll('.cards-card-image img').forEach((img) => {
    if (img.closest('.icon') || new URL(img.src).origin !== window.location.origin) return;
    const optimized = createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]);
    (img.closest('picture') || img).replaceWith(optimized);
  });
  if (!block.classList.contains('product')) {
    const yellow = block.classList.contains('yellow-eyebrow');
    ul.querySelectorAll(':scope > li').forEach((li) => {
      const eyebrow = li.querySelector('.cards-card-body > p:first-child:not(:has(a:not(.footnote), picture))');
      if (!eyebrow?.nextElementSibling?.matches('h2, h3, h4, h5, h6')) return;
      if (yellow) {
        eyebrow.className = 'cards-card-eyebrow';
        li.prepend(eyebrow);
        return;
      }
      const kind = labelKind(eyebrow);
      if (kind) eyebrow.className = `label label-${kind}`;
    });
  }
  ul.querySelectorAll('h2, h3, h4, h5, h6').forEach((heading) => {
    const title = document.createElement('p');
    title.className = `cards-card-title ${heading.tagName.toLowerCase()}`;
    if (heading.id) title.id = heading.id;
    title.append(...heading.childNodes);
    heading.replaceWith(title);
  });
  block.replaceChildren(ul);

  if (block.classList.contains('product') && !block.classList.contains('featured')) {
    ul.querySelectorAll(':scope > li').forEach(decorateProduct);
  }
  if (!block.classList.contains('compact') && !block.classList.contains('no-calculator')) {
    products.forEach(({ product }, li) => linkCalculator(li, product));
  }
  products.forEach(({ product, badge }, li) => {
    trackProduct(li, product, { list: block, index: [...ul.children].indexOf(li) });
    if (badge) {
      trackPromotion(
        badge,
        { id: product.offerId, name: product.offerName },
        badge.querySelector('a:not(.footnote, sup a)'),
      );
    }
  });
}
