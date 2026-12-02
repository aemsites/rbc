/*
 * Table Block
 * Recreate a table
 * https://www.hlx.live/developer/block-collection/table
 */
import fetchLocalPlaceholders from '../../utils/placeholders.js';
import swipeTable from '../../utils/table-swipe.js';
import { createElement } from '../../utils/dom.js';

function buildCell(isHeader) {
  return createElement(isHeader ? 'th' : 'td', isHeader ? { scope: 'col' } : {});
}

export default async function decorate(block) {
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const tbody = document.createElement('tbody');

  const header = !block.classList.contains('no-header');
  if (header) table.append(thead);
  table.append(tbody);

  [...block.children].forEach((child, i) => {
    const row = document.createElement('tr');
    if (header && i === 0) thead.append(row);
    else tbody.append(row);
    [...child.children].forEach((col, j) => {
      const emptyCorner = i === 0 && j === 0 && !col.innerHTML.trim();
      const cell = buildCell(header && i === 0 && !emptyCorner);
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

  if (header && block.classList.contains('column-stack')) {
    const headerCells = [...(thead.rows[0]?.cells || [])];
    const rows = [...tbody.rows];
    const hasEmptyCorner = !headerCells[0]?.textContent.trim();
    const hasExtraCells = rows.some((row) => row.cells.length > headerCells.length);

    if (headerCells.length > 1 && hasEmptyCorner && !hasExtraCells) {
      const sectionHeight = rows.length + 1;
      headerCells.slice(1).forEach((cell, i) => {
        cell.style.gridRowStart = String(i * sectionHeight + 1);
      });
      rows.forEach((row, rowIndex) => {
        const account = row.cells[0]?.textContent.trim() || '';
        [...row.cells].slice(1).forEach((cell, i) => {
          const sectionIndex = i;
          cell.dataset.account = account;
          if (rowIndex === rows.length - 1) cell.dataset.sectionEnd = 'true';
          cell.style.gridRowStart = String(sectionIndex * sectionHeight + rowIndex + 2);
        });
      });
      table.classList.add('column-stack-ready');
    }
  }

  if (block.classList.contains('swipe')) {
    const ph = await fetchLocalPlaceholders();
    swipeTable(table, { previous: ph.previousColumn, next: ph.nextColumn });
  }
}
