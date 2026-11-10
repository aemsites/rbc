/* eslint-disable */
/* global WebImporter */
/**
 * Parser for cards-icons-horizontal-tinted. Base: cards (existing block),
 * variant "icons, horizontal, tinted" -> "Cards (icons, horizontal, tinted)".
 * Source: https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html
 *   (.block-wpr.bg-cool-white.rounded-corners: Ratehub award seal + copy)
 *
 * Source shape (block-context/cards-icons-horizontal-tinted/source.html):
 *   .block-wpr > .block-inner > .table-wpr > .table-row (1..n)
 *     > .table-cell > img (seal)  +  .table-cell > p (copy)
 *
 * Output (content/docs/library/blocks/cards.plain.html, Cards (Icons, Horizontal, Tinted)):
 *   one row per .table-row: image | copy paragraphs
 */
function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

export default function parse(element, { document }) {
  let rows = [...element.querySelectorAll('.table-row')];
  if (!rows.length) rows = [element];

  const cells = [];
  rows.forEach((row) => {
    const img = row.querySelector('img');
    const imageCell = img ? img.closest('.table-cell') : null;
    const textCells = [...row.querySelectorAll('.table-cell')].filter((c) => c !== imageCell);
    const body = [];
    (textCells.length ? textCells : [row]).forEach((c) => {
      const blocks = [...c.querySelectorAll(':scope > p, :scope > h2, :scope > h3, :scope > h4, :scope > ul')]
        .filter((n) => clean(n.textContent));
      if (blocks.length) body.push(...blocks);
      else if (clean(c.textContent)) {
        const p = document.createElement('p');
        p.innerHTML = clean(c.innerHTML);
        body.push(p);
      }
    });
    if (!img && !body.length) return;
    cells.push([img || '', body]);
  });

  const block = WebImporter.Blocks.createBlock(document, { name: 'Cards (icons, horizontal, tinted)', cells });
  element.replaceWith(block);
}
