/*
 * Table Block
 * Recreate a table
 * https://www.hlx.live/developer/block-collection/table
 */
import fetchLocalPlaceholders from '../../utils/placeholders.js';
import swipeTable from '../../utils/table-swipe.js';
import { createElement } from '../../utils/dom.js';

function buildCell(scope) {
  return createElement(scope ? 'th' : 'td', scope ? { scope } : {});
}

function nameTable(table, block) {
  const headings = [...(block.closest('.section')?.querySelectorAll('h1, h2, h3, h4, h5, h6') || [])];
  const heading = headings.filter((element) => !element.closest('.block')
    && element.compareDocumentPosition(block) === Node.DOCUMENT_POSITION_FOLLOWING).at(-1);
  if (heading?.id && heading.textContent.trim()) {
    table.setAttribute('aria-labelledby', heading.id);
  } else {
    // eslint-disable-next-line no-console
    console.warn('Row-header table needs a preceding named heading in its section', block);
  }
}

export default async function decorate(block) {
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const tbody = document.createElement('tbody');

  const header = !block.classList.contains('no-header');
  const rowHeaders = block.classList.contains('row-headers');
  if (rowHeaders) nameTable(table, block);
  if (header) table.append(thead);
  table.append(tbody);

  [...block.children].forEach((child, i) => {
    const row = document.createElement('tr');
    if (header && i === 0) thead.append(row);
    else tbody.append(row);
    const rowHeader = rowHeaders && !(header && i === 0);
    const hasLabel = child.children.length > 1 && child.firstElementChild.textContent.trim();
    if (rowHeader && !hasLabel) {
      // eslint-disable-next-line no-console
      console.warn('Row-header table row needs a text label and a value cell', child);
    }
    [...child.children].forEach((col, j) => {
      const emptyCorner = i === 0 && j === 0 && !col.innerHTML.trim();
      let scope;
      if (header && i === 0 && !emptyCorner) scope = 'col';
      else if (rowHeader && hasLabel && j === 0) scope = 'row';
      const cell = buildCell(scope);
      const align = col.getAttribute('data-align');
      const valign = col.getAttribute('data-valign');
      if (align) cell.style.textAlign = align;
      if (valign) cell.style.verticalAlign = valign;
      cell.append(...col.childNodes);
      row.append(cell);
    });
  });
  block.innerHTML = '';
  block.append(table);

  // stack: on small screens each row becomes a card, so every value carries its column name
  if (header && block.classList.contains('stack')) {
    const labels = [...(thead.rows[0]?.cells || [])].map((cell) => cell.textContent.trim());
    tbody.querySelectorAll('tr').forEach((row) => [...row.cells].forEach((cell, i) => {
      if (i && labels[i]) cell.dataset.label = labels[i];
    }));
  }

  if (block.classList.contains('swipe')) {
    const ph = await fetchLocalPlaceholders();
    swipeTable(table, { previous: ph.previousColumn, next: ph.nextColumn });
  }
}
