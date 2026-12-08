import {
  getProduct, monthlyFees, pickHighlights, keyList, isPrice, calculatorLink,
  rebateFootnotes as rebateNote,
} from '../../utils/products.js';
import { decorateIcons } from '../../scripts/scripts.js';
import fetchLocalPlaceholders from '../../utils/placeholders.js';
import { trackProduct, selectProduct } from '../../scripts/ecommerce-analytics.js';
import { footnoteSup, expandRefs, resolveRefLinks } from '../../utils/footnotes.js';
import { escapeHtml, safeUrl } from '../../utils/dom.js';
import { announceProduct } from '../../utils/product-select.js';

let pickerCount = 0;

/**
 * Optional authored content in a product row, beside the product link: a heading names the
 * option, text is its tagline, a list replaces the highlights and a lone link the button.
 * @param {Element} cell The row's first cell
 * @param {Element} link The product link
 */
function rowOverrides(cell, link) {
  const items = [...cell.children].filter((el) => !el.contains(link));
  const lone = (el) => el.querySelector('a') && el.textContent.trim() === el.querySelector('a').textContent.trim();
  const name = items.find((el) => el.matches('h1, h2, h3, h4, h5, h6'))?.textContent.trim();
  const tagline = items.find((el) => el.matches('p') && !lone(el))?.textContent.trim();
  const cta = items.find(lone)?.querySelector('a');
  const label = cta?.cloneNode(true);
  label?.querySelectorAll('.icon, svg, style').forEach((el) => el.remove());
  return {
    tagline, name, list: items.find((el) => el.matches('ul')), cta, ctaText: label?.textContent.trim(),
  };
}

function detail(product, keys, ph, over = {}) {
  const {
    regular, rebate, regularFootnotes, rebateFootnotes,
  } = monthlyFees(product);
  const sup = (value) => footnoteSup(value, product.productPage);
  const valueProgram = ph.withTheValueProgram || 'with the Value Program';
  const program = calculatorLink(product, valueProgram)?.outerHTML || escapeHtml(valueProgram);
  const rebateLine = rebate
    ? `<span>${escapeHtml(ph.or || 'or')} ${escapeHtml(rebate)}${escapeHtml(ph.perMonth || '/mo')}${sup(rebateNote(product, rebateFootnotes))} ${program}</span>` : '';
  const includes = over.list
    ? [...over.list.children].map((li) => `<li>${expandRefs(li.innerHTML, product.productPage)}</li>`).join('')
    : pickHighlights(product, keys)
      .map((h) => `<li>${h.icon ? `<span class="icon icon-${escapeHtml(h.icon)}"></span>` : ''}${expandRefs(escapeHtml(h.text), product.productPage)}</li>`).join('');
  const cta = over.ctaText || ph.openAccount || 'Open Account';
  return `
    <div class="product-picker-head">
      <p class="product-picker-name">${escapeHtml(product.name)}</p>
      <p class="product-picker-price"><span>${escapeHtml(ph.monthlyFee || 'Monthly fee')}${sup(regularFootnotes)}</span><strong>${escapeHtml(regular)}</strong>${rebateLine}</p>
    </div>
    ${includes ? `<p class="product-picker-includes">${escapeHtml(ph.includes || 'Includes:')}</p><ul>${includes}</ul>` : ''}
    <p class="button-wrapper"><a class="button" href="${safeUrl(over.cta?.getAttribute('href') || product.applyUrl)}">${escapeHtml(cta)}</a></p>`;
}

// optional intro row, then one row per /products/ link with optional claim keys;
// picking an account swaps the detail card
export default async function decorate(block) {
  pickerCount += 1;
  const rows = [...block.children];
  const intro = rows.find((row) => !row.querySelector('a[href*="/products/"]'));
  const refs = rows.filter((row) => row.querySelector('a[href*="/products/"]')).map((row) => {
    const link = row.querySelector('a[href*="/products/"]');
    return [link.getAttribute('href'), keyList(row.children[1]), rowOverrides(row.firstElementChild, link)];
  });
  const [ph, ...found] = await Promise.all([
    fetchLocalPlaceholders(), ...refs.map(([href]) => getProduct(href)),
  ]);
  const keys = new Map(found.map((product, i) => [product, refs[i][1]]));
  const overrides = new Map(found.map((product, i) => [product, refs[i][2]]));
  const products = found.filter(Boolean);
  if (!products.length) return;

  const list = document.createElement('div');
  const tracking = new Map();
  list.className = 'product-picker-list';
  if (intro) {
    intro.className = 'product-picker-intro';
    intro.replaceChildren(...intro.firstElementChild.childNodes);
    list.append(intro);
  }
  const listTitle = intro?.querySelector('h2, h3')?.textContent.trim();
  const group = document.createElement('div');
  group.className = 'product-picker-options';
  group.setAttribute('role', 'radiogroup');
  const card = document.createElement('div');
  card.className = 'product-picker-detail';
  card.setAttribute('aria-live', 'polite');

  products.forEach((product, i) => {
    const { regular, regularFootnotes } = monthlyFees(product);
    const per = isPrice(regular) ? ph.perMonth || '/mo' : '';
    const over = overrides.get(product);
    const option = document.createElement('label');
    option.className = 'product-picker-option';
    option.innerHTML = `<input type="radio" name="product-picker-${pickerCount}" value="${escapeHtml(product.slug)}"${i ? '' : ' checked'}>
      <span class="product-picker-tagline">${escapeHtml(over.tagline || product.tagline || '')}</span>
      <span class="product-picker-option-name">${escapeHtml(over.name || product.name)}</span>
      <span class="product-picker-option-price">${escapeHtml(regular)}${escapeHtml(per)}${footnoteSup(regularFootnotes, product.productPage)}</span>`;
    option.querySelector('input').addEventListener('change', () => {
      card.innerHTML = detail(product, keys.get(product), ph, over);
      announceProduct(over.cta?.getAttribute('href') || product.applyUrl, product.path);
      decorateIcons(card);
      trackProduct(card, product, { index: i });
      selectProduct(option);
      resolveRefLinks(card);
    });
    tracking.set(option, product);
    group.append(option);
  });
  group.setAttribute('aria-label', intro?.querySelector('h2, h3')?.textContent || ph.chooseAnAccount || 'Choose an account');
  list.append(group);
  card.innerHTML = detail(products[0], keys.get(products[0]), ph, overrides.get(products[0]));
  decorateIcons(card);
  block.replaceChildren(list, card);
  await resolveRefLinks(block);
  tracking.forEach((product, option) => trackProduct(option, product, {
    list: block, listTarget: group, listTitle, index: [...group.children].indexOf(option),
  }));
  trackProduct(card, products[0]);
}
