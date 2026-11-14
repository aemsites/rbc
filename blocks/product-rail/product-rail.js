import { createOptimizedPicture, readBlockConfig, toClassName } from '../../scripts/aem.js';
import { decorateExternalLinks } from '../../scripts/scripts.js';
import {
  getProduct, isRebateFee, keyList, modalUrl, offerCells,
} from '../../utils/products.js';
import fetchLocalPlaceholders from '../../utils/placeholders.js';
import { trackProduct, trackPromotion, isProductDetail } from '../../scripts/ecommerce-analytics.js';
import { rateSpan } from '../../utils/rates.js';
import {
  footnoteSup, expandRefs, refIds, resolveRefLinks, normalizeLabel,
} from '../../utils/footnotes.js';
import { createElement, escapeHtml, safeUrl } from '../../utils/dom.js';

const picture = (src, alt, eager) => {
  const optimized = createOptimizedPicture(src, alt, eager, [{ width: '750' }]);
  if (eager) optimized.querySelector('img')?.setAttribute('fetchpriority', 'high');
  return optimized.outerHTML;
};
const cell = (html) => `<div>${html}</div>`;
const row = (...cells) => `<div>${cells.map(cell).join('')}</div>`;

function noteMarker(copy) {
  const normalizeCopy = (text) => text.replace(/\s+/g, ' ').trim();
  const feeCopy = normalizeCopy(copy);
  const feeDisclaimer = [...document.querySelectorAll('.disclaimers > div, .disclaimers li[data-label]')]
    .find((item) => {
      const decorated = 'label' in item.dataset;
      const label = decorated
        ? item.dataset.label : normalizeLabel(item.firstElementChild?.textContent || '');
      const text = decorated
        ? item.textContent.replace(/^\s*\*\)\s*/, '') : item.children[1]?.textContent || '';
      return label === '*' && feeCopy && normalizeCopy(text).startsWith(feeCopy);
    });
  if (feeDisclaimer) {
    return '<a href="#legal-asterisk" class="footnote" data-label="*">*</a>';
  }
  // Keep a separate marker when the page's legal list does not contain this fee note.
  const taken = new Set([...document.querySelectorAll('.disclaimers > div > div:first-child, .disclaimers li[data-label]')]
    .map((el) => el.dataset.label || normalizeLabel(el.textContent)));
  return ['*', '+', '**'].find((mark) => !taken.has(mark));
}

// the rail an author would otherwise write row by row, built from the product record
function railRows(product, ph, eager, cta) {
  const rows = [];
  let offerIndex;
  if (product.cardImage) {
    rows.push(row(picture(product.cardImage, product.cardImageAlt, eager), `<p>${escapeHtml(product.categoryLabel)}</p>`));
  }
  const offer = offerCells(product, ph, { inlineLearnMore: true });
  if (offer) {
    offerIndex = rows.length;
    rows.push(row(...offer));
  }
  if (product.rateFallbackValue) {
    const value = product.rateRateCode
      ? rateSpan(product.rateRateCode, product.rateFallbackValue)
      : escapeHtml(product.rateFallbackValue);
    rows.push(row(`<p>${expandRefs(escapeHtml(product.rateLabel), product.productPage)}</p>`, `<p>${value}</p>`));
  }
  const note = product.feeDisclaimer ? `<sup>${noteMarker(product.feeDisclaimer)}</sup>` : '';
  const calculator = modalUrl(product.calculatorUrl);
  product.fees.forEach((fee, i) => {
    const href = (isRebateFee(fee) && calculator) || fee.detailUrl;
    const labelCopy = escapeHtml(fee.railLabel || fee.label);
    const label = labelCopy.split(/(\[\[[^\]]+\]\])/g).map((part) => {
      if (part.startsWith('[[')) return expandRefs(part, product.productPage);
      return href && part ? `<a href="${safeUrl(href)}">${part}</a>` : part;
    }).join('');
    const inlineIds = keyList({ textContent: refIds(fee.railLabel) });
    const valueIds = keyList({ textContent: fee.footnotes })
      .filter((id) => !inlineIds.includes(id)).join(',');
    rows.push(row(`<p>${label}${i ? '' : note}</p>`, `<p>${escapeHtml(fee.displayValue)}${footnoteSup(valueIds, product.productPage)}</p>`));
  });
  if (product.feeDisclaimer) {
    const details = product.feeDetailsUrl ? ` <a href="${safeUrl(product.feeDetailsUrl)}">${escapeHtml(ph.viewFeeDetails || 'View the fee details')}</a>.` : '';
    rows.push(row(`<p>${note} ${escapeHtml(product.feeDisclaimer)}${details}</p>`));
  }
  const applyLabel = typeof cta === 'string' && cta.trim()
    ? cta.trim() : ph.openAccountOnline || 'Open Account Online';
  const apply = product.applyUrl ? `<p class="button-wrapper"><a class="button primary" href="${safeUrl(product.applyUrl)}">${escapeHtml(applyLabel)}</a></p>` : '';
  rows.push(row(`${apply}<p class="link-wrapper"><a href="#legal-disclaimers">${escapeHtml(ph.viewLegalDisclaimers || 'View legal disclaimers')}</a></p>`));
  return { html: rows.join(''), offerIndex };
}

// once the rail scrolls away, a bar with the page title keeps its apply button in reach;
// it lives on body because the rail's sticky column would trap its z-index
function stickyBar(block) {
  const apply = block.querySelector('.product-rail-cta a.button');
  const title = document.querySelector('main h1');
  if (!apply || !title) return undefined;
  const bar = createElement('div', { class: 'product-rail-bar' });
  bar.innerHTML = `<p class="product-rail-bar-title" aria-hidden="true">${escapeHtml(title.textContent)}</p>
    <p class="button-wrapper"><a class="button primary" href="${safeUrl(apply.href)}">${escapeHtml(apply.textContent.trim())}</a></p>`;
  document.body.append(bar);
  decorateExternalLinks(bar);
  const main = block.closest('main');
  const updateOffset = () => {
    main.style.setProperty('--product-rail-bar-height', `${bar.getBoundingClientRect().height}px`);
  };
  updateOffset();
  new ResizeObserver(updateOffset).observe(bar);
  const section = block.closest('.section');
  new IntersectionObserver(([entry]) => {
    bar.classList.toggle('visible', !entry.isIntersecting && entry.boundingClientRect.top < 0);
  }).observe(section);
  return bar;
}

export default async function decorate(block) {
  const ph = await fetchLocalPlaceholders();
  let record;
  let offerRow;
  const config = readBlockConfig(block);
  // a record link in the first row builds the rail; rows after it are page copy for above the CTA
  const [lead, ...extra] = [...block.children];
  const ctaRows = extra.filter((r) => r.children.length === 2
    && toClassName(r.firstElementChild.textContent) === 'cta');
  const contentRows = extra.filter((r) => !ctaRows.includes(r));
  const link = lead?.querySelector('a[href*="/products/"]');
  if (link && lead.textContent.trim() === link.textContent.trim()) {
    const product = await getProduct(link.getAttribute('href'));
    if (product) {
      record = product;
      const { html, offerIndex } = railRows(
        product,
        ph,
        !!block.closest('main > .section.rail'),
        config.cta,
      );
      block.innerHTML = html;
      offerRow = block.children[offerIndex];
      block.lastElementChild.before(...contentRows);
    }
    await resolveRefLinks(block);
  }
  [...block.children].forEach((r) => {
    const [first, second] = [...r.children];
    if (!second) {
      r.className = r.querySelector('a.button') ? 'product-rail-cta' : 'product-rail-note';
      if (r.querySelector('ul')) r.classList.add('checklist');
      return;
    }
    if (first.querySelector('picture') && !first.textContent.trim()) {
      r.className = 'product-rail-image';
      second.className = 'product-rail-category';
      return;
    }
    // footnote links sit on fee values too, so they don't make a row an offer
    if (second.querySelector('picture, a:not(sup a)') || second.children.length > 1 || second.textContent.trim().length > 60) {
      r.className = 'product-rail-offer offer-box';
      first.className = 'product-rail-eyebrow offer-label';
      [...second.querySelectorAll(':scope > p')]
        .find((p) => !p.querySelector('picture'))?.classList.add('product-rail-offer-headline');
      return;
    }
    r.className = 'product-rail-fee';
  });
  const bar = stickyBar(block);
  if (record) {
    trackProduct(block, record, { detail: isProductDetail() });
    if (offerRow) {
      trackPromotion(
        offerRow,
        { id: record.offerId, name: record.offerName },
        offerRow.querySelector(':scope > div:last-child > p.link-wrapper > a'),
      );
    }
    if (bar) {
      bar.dataset.blockName = 'product-rail';
      trackProduct(bar, record);
    }
  }
}
