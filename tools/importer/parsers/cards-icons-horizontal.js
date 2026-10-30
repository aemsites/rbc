/* eslint-disable */
/* global WebImporter */
/**
 * Parser for cards-icons-horizontal. Base: cards (existing block),
 * variant "icons, horizontal" -> "Cards (icons, horizontal)".
 * Source: https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html
 *   (#cdic .cdic-col: Deposit Insurance + Digital Banking Security Guarantee)
 *
 * Source shape (block-context/cards-icons-horizontal/source.html):
 *   .cdic-col > div.left / div.right (one per item; a third, commented-out Ratehub item is ignored)
 *     > img (icon) + div > p.mar-0 > strong (title) + p (line)
 *
 * Output (content/docs/library/blocks/cards.plain.html, Cards (Icons, Horizontal)):
 *   one row per item: icon image | p "<strong>title</strong><br>line"
 */
function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

export default function parse(element, { document }) {
  const items = [...element.querySelectorAll(':scope > div')].filter((d) => d.querySelector('img') || clean(d.textContent));

  const cells = [];
  items.forEach((item) => {
    const img = item.querySelector('img');
    const paras = [...item.querySelectorAll('p')].filter((p) => clean(p.textContent));
    const p = document.createElement('p');
    paras.forEach((para, i) => {
      if (i > 0) p.append(document.createElement('br'));
      const tmp = document.createElement('span');
      tmp.innerHTML = clean(para.innerHTML);
      p.append(...tmp.childNodes);
    });
    if (!img && !paras.length) return;
    cells.push([img || '', paras.length ? p : '']);
  });

  const block = WebImporter.Blocks.createBlock(document, { name: 'Cards (icons, horizontal)', cells });
  element.replaceWith(block);
}
