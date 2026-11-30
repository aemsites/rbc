import {
  getProduct, offerLegalPage, pickHighlights,
} from '../../utils/products.js';
import fetchLocalPlaceholders from '../../utils/placeholders.js';
import { trackProduct } from '../../scripts/ecommerce-analytics.js';
import {
  createElement, escapeHtml, fragment, safeUrl,
} from '../../utils/dom.js';
import {
  expandRefs, footnoteSup, stripRefs, refIds, resolveRefLinks,
} from '../../utils/footnotes.js';

const wrap = (html) => `<div>${html}</div>`;
const line = (className, ...cells) => `<div${className ? ` class="${className}"` : ''}>${cells.map(wrap).join('')}</div>`;
let comparisonId = 0;

function isChequingComparisonPage() {
  return /(?:^|\/)(?:compare-chequing-accounts|comparer-les-comptes-cheques)(?:\/|$)/
    .test(window.location.pathname);
}

function buildOptionOffer(product) {
  if (!product?.offerBadge) return null;
  const context = [product.offerCaption, product.note].filter(Boolean).join(': ');
  const badge = stripRefs(product.offerBadge).replace(/^\+\s*/, '');
  const href = product.offerDetailsUrl || product.productPage;
  const refs = refIds([product.note, product.offerBadge].join(' '));
  const link = (text) => createElement('a', {
    href: safeUrl(href),
    target: '_blank',
    rel: 'noopener',
  }, createElement('em', {}, text));
  const copy = context
    ? createElement('span', {}, [link(context), createElement('br'), link(`+\u00a0${badge}`)])
    : link(badge);
  return createElement('p', { class: 'account-comparison-option-offer' }, [
    copy,
    fragment(footnoteSup(refs, offerLegalPage(product))),
  ]);
}

// a header row of product links becomes the tagline, product and offer rows
async function renderProductHeader(block) {
  const first = block.firstElementChild;
  if (!first) return undefined;
  const links = [...first.children].slice(1).map((c) => c.querySelector('a[href*="/products/"]'));
  if (!links.length || links.some((a) => !a || a.closest('div').textContent.trim() !== a.textContent.trim())) return undefined;
  const [products, ph] = await Promise.all([Promise.all(links.map((a) => getProduct(a.getAttribute('href')))), fetchLocalPlaceholders()]);
  if (products.some((p) => !p)) return undefined;
  const monthlyFee = (ph.monthlyFee || 'Monthly Fee').toLowerCase();
  const taglines = line('account-comparison-taglines', '', ...products.map((p) => `<p>${escapeHtml(p.tagline)}</p>`));
  const cards = line('account-comparison-products', '', ...products.map((p) => {
    const apply = p.applyUrl ? `<p class="button-wrapper"><a class="button primary" href="${safeUrl(p.applyUrl)}">${escapeHtml(ph.openNow || 'Open Now')}</a></p>` : '';
    return `<h3><a href="${safeUrl(p.productPage)}">${escapeHtml(p.name)}</a></h3><p><strong>${escapeHtml(p.fees[0]?.displayValue)}</strong> ${escapeHtml(monthlyFee)}${footnoteSup(p.fees[0]?.footnotes, p.productPage)}</p>${apply}`;
  }));
  const offers = line('account-comparison-offers', '', ...products.map((p) => {
    if (isChequingComparisonPage()) return buildOptionOffer(p)?.outerHTML || '';
    if (!p.offerBadge) return '';
    const href = p.offerDetailsUrl || p.productPage;
    // the badge is already a link, so the marker sits beside it rather than inside
    return `<p><a href="${safeUrl(href)}" target="_blank" rel="noopener">${escapeHtml(stripRefs(p.offerBadge).replace(/^\+\s*/, ''))}</a>${footnoteSup(refIds(p.offerBadge), offerLegalPage(p))}</p>`;
  }));
  first.insertAdjacentHTML('beforebegin', taglines + cards + offers);
  first.remove();
  await resolveRefLinks(block);
  return products;
}

const MAX_SELECTED_COLUMNS = 2;
const MOBILE_COLUMNS = 2;
const PICKER_DESCRIPTION_LABEL = 'Chooser description';

function columnName(table, col) {
  const cell = table.querySelector(`.account-comparison-products [data-col="${col}"]`)
    || table.querySelector(`.account-comparison-head [data-col="${col}"]`);
  return (cell?.querySelector('h3, h4, a')?.textContent || cell?.textContent || '').trim() || `${col}`;
}

function findCompareLabel(block, ph) {
  const previous = [block.previousElementSibling, block.parentElement?.previousElementSibling];
  const heading = previous
    .map((element) => (element?.matches('h1, h2, h3, h4')
      ? element
      : element?.querySelector('h1, h2, h3, h4')))
    .find((element) => element?.textContent.trim())?.textContent;
  return heading?.trim() || ph.chooseAnAccount;
}

function buildLegacyPicker(block, table, productCols, ph) {
  if (productCols <= MOBILE_COLUMNS) return;
  const chosen = [1, MOBILE_COLUMNS];
  const names = Array.from({ length: productCols }, (_, i) => columnName(table, i + 1));
  const label = ph.chooseAnAccount || 'Choose an account';
  const picker = createElement('fieldset', { class: 'account-comparison-picker' });
  picker.append(createElement('legend', {}, label));
  const selects = chosen.map((value, slot) => {
    const select = createElement('select', { 'aria-label': `${label} ${slot + 1}` });
    names.forEach((name, i) => select.append(createElement('option', { value: i + 1 }, name)));
    select.value = String(value);
    picker.append(select);
    return select;
  });
  const apply = () => {
    const shown = chosen.slice(0, MOBILE_COLUMNS);
    block.style.setProperty('--account-comparison-columns', shown.length);
    table.querySelectorAll('[data-col]').forEach((cell) => {
      const index = shown.indexOf(Number(cell.dataset.col));
      cell.classList.toggle('account-comparison-hidden', index < 0);
      if (index < 0) delete cell.dataset.pos;
      else cell.dataset.pos = index;
    });
  };
  selects.forEach((select, slot) => {
    select.addEventListener('change', () => {
      const next = Number(select.value);
      const other = 1 - slot;
      if (chosen[other] === next) chosen[other] = chosen[slot];
      chosen[slot] = next;
      selects.forEach((item, index) => { item.value = String(chosen[index]); });
      apply();
    });
  });
  block.prepend(picker);
  apply();
}

function buildPicker(block, table, productCols, ph, products = []) {
  comparisonId += 1;
  const prefix = `account-comparison-${comparisonId}`;
  const resultsId = `${prefix}-results`;
  const compareLabel = findCompareLabel(block, ph);
  const selected = new Set();
  const picker = createElement('fieldset', { class: 'account-comparison-picker account-comparison-checkbox-picker' });
  const legend = ph.chooseAnAccount || compareLabel;
  picker.append(createElement('legend', {}, legend));
  const options = createElement('div', { class: 'account-comparison-options' });
  const inputs = [];
  const productRow = table.querySelector('.account-comparison-products');
  const offerRow = table.querySelector('.account-comparison-offers');
  const pickerDescriptionRow = [...table.querySelectorAll('tbody tr')]
    .find((row) => row.querySelector('th[scope="row"]')?.textContent.trim() === PICKER_DESCRIPTION_LABEL);

  Array.from({ length: productCols }, (_, i) => i + 1).forEach((col) => {
    const product = products[col - 1];
    const name = product?.name?.replace(/\s+account$/i, '') || columnName(table, col);
    const id = `${prefix}-account-${col}`;
    const productCell = productRow?.querySelector(`[data-col="${col}"]`);
    const price = productCell?.querySelector('p:not(.button-wrapper)')?.cloneNode(true);
    const offer = offerRow?.querySelector(`[data-col="${col}"]`);
    const descriptionCell = pickerDescriptionRow?.querySelector(`[data-col="${col}"]`);
    const highlight = product && pickHighlights(product)[0];
    let description;
    if (pickerDescriptionRow) {
      if (descriptionCell?.textContent.trim()) {
        description = createElement('div', { class: 'account-comparison-option-description' });
      }
    } else if (highlight?.text) {
      description = createElement(
        'p',
        { class: 'account-comparison-option-description' },
        fragment(expandRefs(escapeHtml(highlight.text), product.productPage)),
      );
    }
    if (description && descriptionCell) {
      description.append(...[...descriptionCell.childNodes].map((node) => node.cloneNode(true)));
      const walker = document.createTreeWalker(description, NodeFilter.SHOW_TEXT);
      const textNodes = [];
      while (walker.nextNode()) textNodes.push(walker.currentNode);
      textNodes.forEach((textNode) => {
        if (textNode.textContent.includes('[[')) {
          textNode.replaceWith(fragment(expandRefs(
            escapeHtml(textNode.textContent),
            product?.productPage,
          )));
        }
      });
    }
    const input = createElement('input', {
      type: 'checkbox',
      id,
      name: `${prefix}-selection`,
      value: col,
      'aria-labelledby': `${id}-name`,
    });
    const label = createElement('label', {
      class: 'account-comparison-option-label',
      for: id,
    }, [
      product?.tagline
        ? createElement('p', { class: 'account-comparison-option-tagline' }, product.tagline) : null,
      createElement('span', {
        class: 'account-comparison-option-name',
        id: `${id}-name`,
      }, name),
    ]);
    const details = createElement('div', { class: 'account-comparison-option-content' }, [
      createElement('div', { class: 'account-comparison-option-heading' }, label),
      description,
    ]);

    if (price) {
      price.classList.add('account-comparison-option-fee');
      price.id = `${id}-fee`;
      input.setAttribute('aria-describedby', price.id);
      details.append(price);
    }
    const offerContent = buildOptionOffer(product);
    if (offerContent) {
      details.append(offerContent);
    } else if (offer?.textContent.trim()) {
      const authoredOffer = createElement('div', { class: 'account-comparison-option-offer' });
      authoredOffer.append(...[...offer.childNodes].map((node) => node.cloneNode(true)));
      details.append(authoredOffer);
    }
    options.append(createElement('div', { class: 'account-comparison-option' }, [input, details]));
    inputs.push(input);
  });

  pickerDescriptionRow?.remove();
  picker.append(options);
  const compareButton = createElement('button', {
    class: 'button primary account-comparison-submit',
    type: 'button',
    'aria-controls': resultsId,
    disabled: true,
  }, compareLabel);
  picker.append(compareButton);
  const scroll = createElement('div', {
    class: 'account-comparison-scroll account-comparison-pending',
    id: resultsId,
  }, table);
  table.tabIndex = -1;
  table.setAttribute('aria-label', compareLabel);

  const changeButton = createElement('button', {
    class: 'button account-comparison-change',
    type: 'button',
    'aria-controls': resultsId,
    'aria-label': legend,
    title: legend,
  }, createElement('span', { 'aria-hidden': 'true' }, '\u21bb'));
  changeButton.hidden = true;

  const applyColumns = () => {
    const shown = inputs
      .filter((input) => input.checked)
      .map((input) => Number(input.value));
    const columnCount = Math.max(shown.length, 2);
    block.style.setProperty('--account-comparison-columns', columnCount);
    block.style.setProperty('--account-comparison-table-width', `${columnCount * 50}%`);
    table.querySelectorAll('[data-col]').forEach((cell) => {
      const index = shown.indexOf(Number(cell.dataset.col));
      cell.classList.toggle('account-comparison-hidden', index < 0);
      if (index < 0) delete cell.dataset.pos;
      else cell.dataset.pos = index;
    });
    inputs.forEach((input) => {
      input.disabled = !input.checked && selected.size >= MAX_SELECTED_COLUMNS;
    });
    compareButton.disabled = selected.size < 2 || selected.size > MAX_SELECTED_COLUMNS;
  };

  inputs.forEach((input) => {
    input.addEventListener('change', () => {
      const col = Number(input.value);
      if (input.checked && selected.size >= MAX_SELECTED_COLUMNS) {
        input.checked = false;
        return;
      }
      if (input.checked) selected.add(col);
      else selected.delete(col);
      applyColumns();
    });
  });

  compareButton.addEventListener('click', () => {
    if (compareButton.disabled) return;
    picker.hidden = true;
    changeButton.hidden = false;
    scroll.classList.remove('account-comparison-pending');
    block.dispatchEvent(new Event('account-comparison-view-change'));
    table.focus();
  });
  changeButton.addEventListener('click', () => {
    picker.hidden = false;
    changeButton.hidden = true;
    scroll.classList.add('account-comparison-pending');
    block.dispatchEvent(new Event('account-comparison-view-change'));
    inputs.find((input) => input.checked)?.focus();
  });

  block.replaceChildren(picker, changeButton, scroll);
  applyColumns();
  return { productRow, scroll };
}

function addStickySummary(block, table, scroll, productRow) {
  if (!productRow) return;

  const sticky = createElement('div', {
    class: 'account-comparison-sticky',
    'aria-hidden': 'true',
  });
  const stickyTable = table.cloneNode(false);
  stickyTable.classList.add('account-comparison-sticky-table');
  const stickyRow = productRow.cloneNode(true);
  const taglines = table.querySelector('.account-comparison-head');
  if (taglines) {
    productRow.querySelectorAll('[data-col]').forEach((cell) => {
      const tagline = taglines.querySelector(`[data-col="${cell.dataset.col}"]`);
      if (!tagline) return;
      const label = createElement('div', {
        class: 'account-comparison-product-tagline',
      });
      label.append(...[...tagline.childNodes].map((node) => node.cloneNode(true)));
      cell.prepend(label);
      stickyRow.querySelector(`[data-col="${cell.dataset.col}"]`).prepend(label.cloneNode(true));
    });
  }
  stickyRow.querySelectorAll('[id]').forEach((element) => { element.removeAttribute('id'); });
  stickyRow.querySelectorAll('a, button').forEach((element) => { element.tabIndex = -1; });
  stickyTable.append(createElement('tbody', {}, stickyRow));
  sticky.append(stickyTable);
  block.append(sticky);

  const sync = () => {
    const title = document.querySelector('main > .section.sticky-title');
    const titleRect = title?.getBoundingClientRect();
    const titleIsSticky = title && window.getComputedStyle(title).position === 'sticky';
    const top = titleIsSticky && titleRect.top <= 0 ? Math.max(0, titleRect.bottom) : 0;
    const productRect = productRow.getBoundingClientRect();
    const tableRect = table.getBoundingClientRect();
    const scrollRect = scroll.getBoundingClientRect();
    const summaryHeight = sticky.getBoundingClientRect().height || productRect.height || 0;
    const resultsPending = window.innerWidth < 768
      && scroll.classList.contains('account-comparison-pending');
    const visible = !resultsPending
      && productRect.top <= top
      && tableRect.bottom > top + summaryHeight;

    productRow.querySelectorAll('[data-col]').forEach((cell) => {
      const cloned = stickyRow.querySelector(`[data-col="${cell.dataset.col}"]`);
      cloned.classList.toggle(
        'account-comparison-hidden',
        cell.classList.contains('account-comparison-hidden'),
      );
      if (cell.dataset.pos === undefined) delete cloned.dataset.pos;
      else cloned.dataset.pos = cell.dataset.pos;
    });
    sticky.hidden = !visible;
    if (!visible) return;
    sticky.style.top = `${top}px`;
    sticky.style.left = `${scrollRect.left}px`;
    sticky.style.width = `${scrollRect.width}px`;
    stickyTable.style.width = `${tableRect.width || table.scrollWidth}px`;
    stickyTable.style.transform = `translateX(${-scroll.scrollLeft}px)`;
  };

  scroll.addEventListener('scroll', sync, { passive: true });
  block.addEventListener('account-comparison-view-change', sync);
  window.addEventListener('scroll', sync, { passive: true });
  window.addEventListener('resize', sync);
  sync();
}

export default async function decorate(block) {
  const products = await renderProductHeader(block);
  const chequingComparison = isChequingComparisonPage();
  if (chequingComparison) {
    block.classList.add('account-comparison-compare-chequing');
    block.parentElement?.classList.add('account-comparison-chequing-wrapper');
  }
  const rows = [...block.children];
  const collapsed = block.classList.contains('collapsed');
  // Of two trailing action rows, account opening follows the group; Learn More stays visible.
  const footerRow = collapsed && rows.length > 1 && rows.slice(-2).every((row) => {
    const [label, ...values] = row.children;
    return label && !label.textContent.trim() && !label.querySelector('img, svg')
      && values.length > 0 && values.every((cell) => {
      const links = cell.querySelectorAll('a');
      return links.length === 1 && cell.textContent.trim() === links[0].textContent.trim();
    });
  }) ? rows.at(-1) : undefined;
  const cols = Math.max(...rows.map((row) => row.children.length));
  const table = createElement('table');
  const thead = createElement('thead');
  const tbody = createElement('tbody');
  table.role = 'table';
  thead.role = 'rowgroup';
  tbody.role = 'rowgroup';
  table.append(thead, tbody);

  const toggleGroup = (tr, open) => {
    let next = tr.nextElementSibling;
    while (next && !next.matches('.account-comparison-group, .account-comparison-footer')) {
      next.hidden = !open;
      next = next.nextElementSibling;
    }
  };

  let groups = 0;
  rows.forEach((row, i) => {
    const cells = [...row.children];
    const tr = createElement('tr');
    tr.role = 'row';

    if (cells.length === 1) {
      groups += 1;
      tr.className = 'account-comparison-group';
      const th = createElement('th');
      th.colSpan = cols;
      th.scope = 'colgroup';
      th.role = 'columnheader';
      const button = createElement('button');
      button.type = 'button';
      button.setAttribute('aria-expanded', String(!collapsed && groups <= 2));
      button.append(...cells[0].childNodes);
      button.addEventListener('click', () => {
        const open = button.getAttribute('aria-expanded') !== 'true';
        button.setAttribute('aria-expanded', String(open));
        toggleGroup(tr, open);
      });
      th.append(button);
      tr.append(th);
      tbody.append(tr);
      return;
    }

    const header = i === 0;
    cells.forEach((cell, c) => {
      const empty = !cell.textContent.trim() && !cell.querySelector('img, svg');
      const isHeader = !empty && (header || c === 0);
      const el = createElement(isHeader ? 'th' : 'td');
      if (isHeader) el.scope = header ? 'col' : 'row';
      el.append(...cell.childNodes);
      if (!header && c > 0 && cells.length < cols) el.colSpan = cols - cells.length + 1;
      // the mobile layout changes display, which drops native table semantics
      el.role = 'cell';
      if (isHeader) el.role = header ? 'columnheader' : 'rowheader';
      if (c === 0 && empty) el.dataset.empty = '';
      if (c > 0) {
        if (el.colSpan > 1) el.dataset.span = '';
        else el.dataset.col = c;
      }
      tr.append(el);
    });
    if (header) {
      tr.className = 'account-comparison-head';
      thead.append(tr);
    } else {
      if (!groups && tr.querySelector('a.button')) tr.className = 'account-comparison-products';
      if (!groups && row.classList.contains('account-comparison-taglines')) tr.className = 'account-comparison-taglines';
      if (!groups && row.classList.contains('account-comparison-offers')) tr.className = 'account-comparison-offers';
      if (row === footerRow) tr.classList.add('account-comparison-footer');
      tbody.append(tr);
    }
  });

  tbody.querySelectorAll('.account-comparison-group').forEach((tr) => {
    toggleGroup(tr, tr.querySelector('button').getAttribute('aria-expanded') === 'true');
  });

  block.replaceChildren(table);
  if (chequingComparison) {
    let scroll;
    let summaryRow;
    if (cols > 3) {
      const picker = buildPicker(
        block,
        table,
        cols - 1,
        await fetchLocalPlaceholders(),
        products || [],
      );
      summaryRow = picker.productRow;
      scroll = picker.scroll;
    } else {
      scroll = createElement('div', { class: 'account-comparison-scroll' }, table);
      block.replaceChildren(scroll);
      summaryRow = table.querySelector('.account-comparison-products');
    }
    addStickySummary(block, table, scroll, summaryRow || table.querySelector('.account-comparison-products'));
  } else if (cols > 3) {
    buildLegacyPicker(block, table, cols - 1, await fetchLocalPlaceholders());
  }
  await resolveRefLinks(block);
  if (products) {
    // The structured header renders taglines in thead, then products in the first body row.
    const productRow = tbody.firstElementChild;
    productRow.querySelectorAll(':scope > td[data-col]').forEach((cell, index) => {
      if (products[index]) {
        trackProduct(cell, products[index], {
          list: block, listTarget: productRow, index,
        });
      }
    });
  }
}
