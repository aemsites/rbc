import {
  createOptimizedPicture, readBlockConfig, toCamelCase, toClassName,
} from '../../scripts/aem.js';
import {
  createElement, escapeHtml, labelKind, safeUrl,
} from '../../utils/dom.js';
import { decorateIcons } from '../../scripts/scripts.js';
import {
  footnoteSup, expandRefs, stripRefs, refIds, resolveRefLinks, expandAuthoredRefs,
} from '../../utils/footnotes.js';
import {
  getProduct, getProducts, monthlyFees, pickHighlights, keyList, offerLegalPage, isPrice, zeroPrice,
  calculatorLink, cardFootnotes, priceFootnotes, rebateFootnotes as rebateNote,
} from '../../utils/products.js';
import fetchLocalPlaceholders from '../../utils/placeholders.js';
import { trackProduct, trackPromotion } from '../../scripts/ecommerce-analytics.js';
import { rateSpan } from '../../utils/rates.js';
import { swapOnProductSelect } from '../../utils/product-select.js';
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

// unit 'label' spells out the fee under the amount ("monthly fee") instead of "/mo" beside it
function priceLine(product, ph, unit) {
  const { regular, rebate, rebateFootnotes } = monthlyFees(product);
  if (!regular) return '';
  // French cards lead each amount with "Frais mensuels de" instead of a "/mois" suffix
  const before = ph.monthlyFeeOf ? `<span class="cards-product-unit-before">${escapeHtml(ph.monthlyFeeOf)}</span>` : '';
  const per = (value) => (isPrice(value) && !before ? escapeHtml(ph.perMonth || '/mo') : '');
  const sup = (value) => footnoteSup(value, product.productPage);
  const price = product.fees[0]?.amount === 0 && !isPrice(regular) ? zeroPrice() : regular;
  const amount = (value, footnotes) => (unit === 'label'
    ? `<span class="cards-product-amount"><strong>${escapeHtml(value)}</strong><span class="cards-product-unit">${escapeHtml(ph.monthlyFee || 'Monthly Fee')}${sup(footnotes)}</span></span>`
    : `<span class="cards-product-amount">${before}<strong>${escapeHtml(value)}</strong>${per(value)}${sup(footnotes)}</span>`);
  const regularAmount = amount(price, priceFootnotes(product.fees[0], product));
  if (!rebate || rebate === regular) return `<p class="cards-product-price">${regularAmount}</p>`;
  return `<p class="cards-product-price cards-product-price-split">${regularAmount}
    <em class="cards-product-or">${escapeHtml(ph.or || 'or')}</em>
    <span class="cards-product-rebate">${amount(rebate, rebateNote(product, rebateFootnotes))}
    <span class="cards-product-rebate-label">${escapeHtml(ph.withTheValueProgram || 'with the Value Program')}</span></span></p>`;
}

const WAIVER_ICONS = { student: 'graduate', newcomer: 'plane' };

function waiverLines(product, ph, all) {
  if (product.variantOf || !product.productCode) return '';
  const variants = all.filter((p) => p.variantOf === product.productCode
    && p.productPage !== product.productPage && p.fees.length);
  if (!variants.length) return '';
  const per = (value) => (isPrice(value) ? escapeHtml(ph.perMonth || '/mo') : '');
  return `<ul class="cards-product-waivers">${variants.map((variant) => {
    const { fees: [fee], productPage, persona } = variant;
    const label = ph[toCamelCase(`waiver-${persona}`)] || fee.label;
    const icon = WAIVER_ICONS[persona] ? `<span class="icon icon-${WAIVER_ICONS[persona]}"></span>` : '';
    const period = fee.period ? `<p class="cards-product-waiver-period">${expandRefs(escapeHtml(fee.period), productPage)}</p>` : '';
    const badge = variant.offerBadge
      ? `<p class="cards-product-waiver-offer">${offerLink(variant, stripRefs(variant.offerBadge))}${footnoteSup(refIds(variant.offerBadge), offerLegalPage(variant), { plain: true })}</p>` : '';
    return `<li>
      <p class="cards-product-waiver-name">${icon}<a href="${safeUrl(productPage)}">${escapeHtml(label)}</a>${footnoteSup(fee.waiverFootnotes || fee.footnotes, productPage)}</p>
      ${badge}<p class="cards-product-amount"><strong>${escapeHtml(fee.displayValue)}</strong>${per(fee.displayValue)}</p>${period}</li>`;
  }).join('')}</ul>`;
}

function cardLabel(product, ph, label) {
  if (label === 'none') return '';
  return `<p>${escapeHtml(product.categoryLabel || ph[toCamelCase(`category-${product.category}`)])}</p>`;
}

// what an author writes in a product row replaces that part of the record's card: a heading the
// name, text above the link the eyebrow, text below it the tagline and note, a list the
// highlights, a picture the image, lone links the card's links, and a promo label (italic
// underlined) with the lines under it the offer
function rowExtras(cell, link) {
  const extras = [...cell.children];
  const at = extras.findIndex((el) => el.contains(link));
  const picture = extras.find((el) => el.querySelector('picture, img'));
  const list = extras.find((el) => el.matches('ul, ol'));
  const heading = extras.find((el) => el.matches('h1, h2, h3, h4, h5, h6'));
  const isLink = (el) => el.querySelector('a') && el.textContent.trim() === el.querySelector('a').textContent.trim();
  const links = extras.filter((el, i) => i !== at && el !== picture && isLink(el));
  const isText = (el, i) => i !== at && ![picture, list, heading].includes(el)
    && !links.includes(el);
  const label = extras.findIndex((el, i) => isText(el, i) && labelKind(el) === 'promo');
  const offer = [];
  for (let i = label; label >= 0 && i < extras.length; i += 1) {
    if (i > label && !isText(extras[i], i)) break;
    offer.push(extras[i]);
  }
  const text = (el, i) => isText(el, i) && !offer.includes(el);
  return {
    picture: picture?.querySelector('picture, img'),
    list,
    heading,
    links,
    cta: links[0]?.querySelector('a'),
    offer,
    eyebrow: extras.filter((el, i) => i < at && text(el, i)),
    lines: extras.filter((el, i) => i > at && text(el, i)),
  };
}

const outer = (els) => els.map((el) => el.outerHTML).join('');

function productBody(product, ph, variant, keys = [], options = {}) {
  const {
    eyebrow = [], lines = [], list, links = [], heading,
  } = options.extras || {};
  const page = product.productPage;
  const cta = options.cta || ph.openAccount || 'Open Account';
  const sup = (value) => footnoteSup(value, page);
  const showRate = product.rateFallbackValue && (!keys.length || keys.includes('rate'));
  const colon = document.documentElement.lang.startsWith('fr') ? '\u00a0:' : ':';
  const rate = showRate
    ? `<li>${expandRefs(escapeHtml(product.rateLabel), page)}${colon} ${product.rateRateCode ? rateSpan(product.rateRateCode, product.rateFallbackValue) : escapeHtml(product.rateFallbackValue)}</li>` : '';
  const highlights = pickHighlights(product, keys.filter((k) => k !== 'rate'))
    .map((h) => `<li>${claim(h.text, h.url, page)}</li>`).join('') + rate;
  const note = product.note && !lines.length ? `<p class="cards-product-note">${expandRefs(escapeHtml(product.note), page)}</p>` : '';
  const [fee] = product.fees;
  const feeSup = sup(variant === 'compact' ? cardFootnotes(fee, product) : fee?.footnotes);
  const name = heading ? heading.innerHTML : escapeHtml(product.name);
  const productLink = safeUrl(product.productPage);
  if (variant === 'compact') {
    return `<h3>${name}</h3><p class="cards-product-price">${escapeHtml(fee?.label)} <span class="cards-product-amount"><strong>${escapeHtml(fee?.displayValue)}</strong>${feeSup}</span></p>
      <p class="link-wrapper"><a href="${productLink}">${escapeHtml(ph.viewAccount || 'View Account')}</a></p>`;
  }
  if (variant === 'picture') {
    const pricing = monthlyFees(product).rebate ? priceLine(product, ph)
      : `<p>${escapeHtml(ph.monthlyFee || 'Monthly Fee')}${colon} ${escapeHtml(fee?.displayValue)}${feeSup}</p>`;
    return `${cardLabel(product, ph, options.label)}<h3><a href="${productLink}">${name}</a></h3>
      ${pricing}${note}<ul>${highlights}</ul>
      <p class="button-wrapper"><a class="button primary" href="${productLink}">${escapeHtml(ph.learnMore || 'Learn More')}</a>${product.applyUrl ? ` <a class="button secondary" href="${safeUrl(product.applyUrl)}">${escapeHtml(cta)}</a>` : ''}</p>`;
  }
  const offerPage = offerLegalPage(product);
  const badge = product.offerBadge && options.offer !== false
    ? `<p class="cards-product-badge"><em>${offerLink(product, stripRefs(product.offerBadge))}${footnoteSup(refIds(product.offerBadge), offerPage, { plain: true })}</em></p>` : '';
  const caption = product.offerBadge && product.offerCaption
    ? `<p class="cards-product-caption"><em>${expandRefs(escapeHtml(product.offerCaption), offerPage)}</em></p>` : '';
  const actions = links.length ? `<div class="cards-product-actions">${outer(links)}</div>` : `${product.applyUrl ? button(cta, product.applyUrl, 'primary') : ''}
    <p class="link-wrapper"><a href="${productLink}">${escapeHtml(ph.viewMoreAccountBenefits || 'View More Account Benefits')}</a></p>`;
  const ribbon = eyebrow.find((el) => labelKind(el) === 'tag');
  const lead = eyebrow.filter((el) => el !== ribbon);
  const priceNotes = (options.priceNotes || []).map((el) => `<p class="cards-product-note">${el.innerHTML}</p>`).join('');
  return `${ribbon ? `<p class="cards-product-ribbon">${escapeHtml(ribbon.textContent.trim())}</p>` : ''}${lead.length ? outer(lead) : cardLabel(product, ph, options.label)}<h3>${name}</h3>
    ${lines.length ? outer(lines) : `<p>${escapeHtml(product.tagline)}</p>`}${list ? list.outerHTML : `<ul>${highlights}</ul>`}
    ${waiverLines(product, ph, options.all || [])}${badge}${caption}${priceLine(product, ph, options.unit)}${priceNotes}${note}${actions}`;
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
    offer: !block.classList.contains('no-offer'),
    unit: block.classList.contains('yellow-eyebrow') ? 'label' : undefined,
    all: await getProducts(),
  };
  const productLink = (row) => row.firstElementChild?.querySelector('a[href*="/products/"]');
  const rows = [...block.children].filter((row) => {
    const a = productLink(row);
    const alone = a?.parentElement.textContent.trim() === a?.textContent.trim();
    return a && alone && row.children.length <= 3;
  });
  if (!rows.length) {
    // authored-only cards still carry [[id]] markers, which the page-wide pass leaves to this block
    expandAuthoredRefs(block);
    await resolveRefLinks(block);
    return records;
  }
  const ph = await fetchLocalPlaceholders();
  const variant = ['compact', 'picture', 'featured'].find((word) => block.classList.contains(word));
  const featured = variant === 'featured' && await import('./featured.js');
  await Promise.all(rows.map(async (row) => {
    const link = productLink(row);
    const product = await getProduct(link.getAttribute('href'));
    if (!product) { row.remove(); return; }
    expandAuthoredRefs(row, product.productPage);
    records.set(row, { product });
    const priceCell = row.children[2];
    const priceLines = priceCell?.children.length ? [...priceCell.children] : [priceCell];
    const priceNotes = priceLines.filter((el) => el?.textContent.trim());
    const extras = rowExtras(row.firstElementChild, link);
    // the highlight-keys cell can also hold no-offer, hiding this card's offer only
    const cellWords = keyList(row.children[1]);
    const keys = cellWords.filter((word) => !['no-offer', 'no-tagline'].includes(word));
    const offer = options.offer && !cellWords.includes('no-offer');
    const tagline = !cellWords.includes('no-tagline');
    if (featured) {
      const highlights = pickHighlights(product, keys)
        .map((h) => ({ icon: h.icon, html: claim(h.text, h.url, product.productPage) }));
      const label = options.label === 'none' ? '' : product.categoryLabel;
      const {
        picture, eyebrow, list, heading, offer: authoredOffer,
      } = extras;
      let { cta, lines } = extras;
      // offer cards: a plain link replaces the benefits link, a bold one the button, and text
      // after the list is a note
      const pill = block.classList.contains('offer');
      const order = [...row.firstElementChild.children];
      const afterList = (el) => pill && list && order.indexOf(el) > order.indexOf(list);
      const bold = (el) => el.querySelector('a.button, strong a, b a');
      const more = pill ? extras.links.find((el) => !bold(el))?.querySelector('a') : undefined;
      if (pill) cta = extras.links.find(bold)?.querySelector('a');
      const notes = lines.filter(afterList);
      lines = lines.filter((el) => !notes.includes(el));
      const banded = block.classList.contains('banded');
      const body = featured.default(product, ph, highlights, {
        cta,
        lines: [...eyebrow, ...lines],
        list,
        heading,
        ctaText: options.cta,
        banded,
        offer,
        authoredOffer,
        tagline,
        button: !block.classList.contains('no-cta'),
        pill,
        more,
        notes,
      });
      const art = banded ? null : featured.featuredArt(product, label, picture);
      row.replaceChildren(...[art, body].filter(Boolean));
      return;
    }
    const body = document.createElement('div');
    body.innerHTML = productBody(product, ph, variant, keys, {
      ...options, offer, extras, priceNotes,
    });
    records.set(row, { product, badge: body.querySelector('p.cards-product-badge') });
    if (variant !== 'compact') body.dataset.category = product.category;
    row.replaceChildren(body);
    if (body.querySelector('.cards-product-waivers .icon')) decorateIcons(body);
    const picture = extras.picture || (variant === 'picture' && product.image
      && createOptimizedPicture(product.image, product.imageAlt));
    if (picture) {
      const image = document.createElement('div');
      image.append(picture);
      if (variant === 'picture') row.append(image);
      else row.prepend(image);
    }
  }));
  expandAuthoredRefs(block);
  await resolveRefLinks(block);
  return records;
}

function decorateProduct(li) {
  const body = li.querySelector('.cards-card-body');
  const heading = body?.querySelector('.cards-card-title');
  if (!heading) return;
  const ribbon = body.querySelector(':scope > .cards-product-ribbon');
  if (ribbon) li.prepend(ribbon);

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
  if (!product.calculatorUrl?.trim()) return;
  const link = calculatorLink(product, label.textContent);
  if (!link) {
    // eslint-disable-next-line no-console
    console.warn(`cards: invalid calculatorUrl on ${product.path}`);
    return;
  }
  label.replaceChildren(link);
}

// a third cell holding only a colour paints the image cell with it
let detailCount = 0;

function decorateDetail(li, detail, ph, front, flip) {
  detailCount += 1;
  detail.className = 'cards-card-detail';
  detail.id = `cards-card-detail-${detailCount}`;
  detail.hidden = true;
  const heading = li.querySelector('h2, h3, h4, h5, h6');
  const title = document.createElement('p');
  title.className = 'cards-card-detail-title';
  title.textContent = heading?.textContent || '';
  const detailArt = detail.firstElementChild;
  const hasDetailArt = detailArt?.matches('p')
    && detailArt.children.length === 1
    && detailArt.firstElementChild.matches('picture, img, .icon')
    && !detailArt.textContent.trim();
  const icon = hasDetailArt ? detailArt : li.querySelector('.cards-card-image')?.cloneNode(true);
  icon?.classList.add('cards-card-image');
  const iconButton = (className, label) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = className;
    el.setAttribute('aria-label', `${label}: ${title.textContent}`);
    return el;
  };
  const labelLink = front?.querySelector(':scope > p:last-child > a:only-child[href="#details"]');
  const labelText = labelLink?.textContent.trim();
  const labelParagraph = labelLink?.parentElement;
  const authoredLabel = labelText && labelParagraph.textContent.trim() === labelText ? labelText : '';
  if (authoredLabel) labelParagraph.remove();
  const label = authoredLabel || ph.learnMore || 'Learn More';
  const open = iconButton('cards-card-open', label);
  open.textContent = label;
  const close = iconButton('cards-card-close', ph.close || 'Close');
  open.setAttribute('aria-expanded', 'false');
  open.setAttribute('aria-controls', detail.id);
  detail.prepend(...[close, icon, title].filter(Boolean));
  li.append(open);
  const frontFace = flip ? createElement('div', { class: 'cards-card-front' }, [...li.childNodes]) : null;
  if (frontFace) {
    li.append(frontFace);
    detail.hidden = false;
    detail.inert = true;
  }
  const toggle = (show) => {
    if (frontFace) {
      li.classList.toggle('flipped', show);
      frontFace.inert = show;
      detail.inert = !show;
    } else detail.hidden = !show;
    open.setAttribute('aria-expanded', show);
    (show ? close : open).focus();
  };
  open.addEventListener('click', () => toggle(true));
  close.addEventListener('click', () => toggle(false));
  detail.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
  li.append(detail);
}

/**
 * Splits the cards into one list per product category, each followed by the category's
 * "view all" link from placeholders (`view-all-{category}` and `view-all-{category}-url`).
 * @param {Element} block the cards block
 * @param {Element} ul the decorated card list
 * @param {Map<Element, {product: object}>} products product records keyed by card
 */
async function groupByCategory(block, ul, products) {
  const ph = await fetchLocalPlaceholders();
  const groups = new Map();
  [...ul.children].forEach((li) => {
    const category = products.get(li)?.product.category || '';
    groups.set(category, [...(groups.get(category) || []), li]);
  });
  block.style.setProperty('--cards-total', ul.children.length);
  let start = 1;
  block.replaceChildren(...[...groups].flatMap(([category, items]) => {
    const place = (el) => {
      el.style.setProperty('--start', start);
      el.style.setProperty('--cards', items.length);
      return el;
    };
    const list = place(createElement('ul', {}, items));
    const label = category && ph[toCamelCase(`view-all-${category}`)];
    const href = category && ph[toCamelCase(`view-all-${category}-url`)];
    const link = label && href && createElement('a', { href: safeUrl(href) }, [
      createElement('span', { class: `icon icon-${toClassName(category)}` }),
      label,
    ]);
    const cta = link && place(createElement('p', { class: 'link-wrapper cards-category-cta' }, link));
    start += items.length;
    return [list, cta].filter(Boolean);
  }));
  decorateIcons(block);
}

export default async function decorate(block) {
  if (block.classList.contains('tinted-alternate')) block.classList.add('tinted');
  if (block.classList.contains('feed')) await (await import('./feed.js')).default(block);
  const records = block.classList.contains('product') ? await renderProductRows(block) : new Map();
  const products = new Map();
  const expandable = block.classList.contains('expandable');
  const icons = block.classList.contains('icons');
  const ph = expandable ? await fetchLocalPlaceholders() : {};
  const ul = document.createElement('ul');
  [...block.children].forEach((row) => {
    const li = document.createElement('li');
    if (records.has(row)) products.set(li, records.get(row));
    while (row.firstElementChild) li.append(row.firstElementChild);
    const front = li.children[1];
    const detail = expandable && li.children.length > 2 ? li.lastElementChild : null;
    detail?.remove();
    if (block.classList.contains('tile')) {
      decorateTile(li, tileWords(block));
      ul.append(li);
      return;
    }
    [...li.children].filter((div) => !div.className).forEach((div) => {
      if (!div.children.length && !div.textContent.trim()) { div.remove(); return; }
      const media = div.querySelector('picture, img, .icon');
      const copy = div.textContent.replace(media?.textContent || '', '').trim();
      const only = div.children.length === 1 && media && !copy;
      const leading = li.children.length === 2 && div === li.firstElementChild;
      const badge = icons && leading && !media && copy;
      if (badge) div.className = 'cards-card-image cards-card-badge';
      else div.className = only ? 'cards-card-image' : 'cards-card-body';
    });
    if (detail) decorateDetail(li, detail, ph, front, block.classList.contains('list'));
    ul.append(li);
  });
  ul.querySelectorAll('.cards-card-image img').forEach((img) => {
    if (img.closest('.icon') || new URL(img.src).origin !== window.location.origin) return;
    const optimized = createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]);
    const replacement = optimized.querySelector('img');
    ['width', 'height'].forEach((attribute) => {
      if (img.hasAttribute(attribute)) {
        replacement?.setAttribute(attribute, img.getAttribute(attribute));
      }
    });
    (img.closest('picture') || img).replaceWith(optimized);
  });
  const yellow = block.classList.contains('yellow-eyebrow');
  if (yellow || !block.classList.contains('product')) {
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
    heading.classList.add('cards-card-title', heading.tagName.toLowerCase());
  });
  block.replaceChildren(ul);

  if (block.classList.contains('product') && !block.classList.contains('featured')) {
    ul.querySelectorAll(':scope > li').forEach(decorateProduct);
  }
  if (block.matches('.product.featured.offer')) {
    const { decorateAuthoredOffer } = await import('./featured.js');
    ul.querySelectorAll(':scope > li').forEach((li) => { if (!products.has(li)) decorateAuthoredOffer(li); });
  }
  // a head beside the body can share a grid row with the other cards' heads
  if (block.matches('.product:not(.featured, .compact, .picture, .yellow-eyebrow)')) {
    ul.querySelectorAll(':scope > li > .cards-card-body > .cards-product-head')
      .forEach((head) => head.parentElement.before(head));
  }
  if (!block.classList.contains('compact') && !block.classList.contains('no-calculator')) {
    products.forEach(({ product }, li) => linkCalculator(li, product));
  }
  if (block.classList.contains('category-ctas')) await groupByCategory(block, ul, products);
  // swap: cards of one category are alternates; the account picked elsewhere on the page shows
  if (block.classList.contains('swap')) {
    const groups = new Map();
    products.forEach(({ product }, li) => {
      li.dataset.product = product.path;
      groups.set(product.category, [...(groups.get(product.category) || []), li]);
    });
    groups.forEach((cards) => swapOnProductSelect(cards));
  }
  if (block.classList.contains('student-check')) {
    const [{ default: studentCheck }, all, labels] = await Promise.all([
      import('./student-check.js'), getProducts(), fetchLocalPlaceholders()]);
    studentCheck(products, all, labels);
  }
  const cards = [...block.querySelectorAll(':scope > ul > li')];
  products.forEach(({ product, badge }, li) => {
    trackProduct(li, product, { list: block, index: cards.indexOf(li) });
    if (badge) {
      trackPromotion(
        badge,
        { id: product.offerId, name: product.offerName },
        badge.querySelector('a:not(.footnote, sup a)'),
      );
    }
  });
}
