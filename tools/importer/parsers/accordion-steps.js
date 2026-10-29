/* eslint-disable */
/* global WebImporter */
/**
 * Parser for accordion-steps. Base: accordion (existing block) -> "Accordion", plus default content.
 * Source: https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html
 *   (section.get-your-100 .grid-wpr.eh-wpr: the Step 1 / Step 2 boxes)
 *
 * Source shape (block-context/columns-33-66/source.html):
 *   .grid-wpr > .grid-half x2 > .box
 *     > .box-num > h3 ("Step N")
 *     > p.h5 (bold lead) / p (copy)
 *     > div > p (intro) + .accordion > .accordion-panel x5
 *         > button.collapse-toggle (activity) + .collapse-content > .collapse-inner (explanation)
 *
 * Output: the steps as default content, and the qualifying activities as an Accordion block
 *   (content/docs/library/blocks/accordion.plain.html). Each accordion item is one row of
 *   2 cells: title cell = the activity | content cell = its explanation.
 *     h3 Step 1, p <strong>lead</strong>, p copy, h3 Step 2, p intro, Accordion (5 items)
 *   Blocks can't nest, so live's two side-by-side cards become default content in the
 *   heading's section (rc4, light-grey), as the author arranged it in DA.
 */
function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function accordion(source, document) {
  const cells = [];
  source.querySelectorAll('.accordion-panel').forEach((panel) => {
    const toggle = panel.querySelector('.collapse-toggle, button');
    const inner = panel.querySelector('.collapse-inner') || panel.querySelector('.collapse-content');
    if (!toggle || !clean(toggle.textContent)) return;
    // title cell
    const title = document.createElement('p');
    title.innerHTML = clean(toggle.innerHTML);
    // content cell
    const body = document.createElement('p');
    body.innerHTML = inner ? clean(inner.innerHTML) : '';
    cells.push([title, body]);
  });
  return cells.length ? WebImporter.Blocks.createBlock(document, { name: 'Accordion', cells }) : null;
}

function stepContent(box, document) {
  const out = [];
  const walk = (parent) => {
    [...parent.children].forEach((child) => {
      const tag = child.tagName;
      if (/^H[1-6]$/.test(tag)) {
        const h = document.createElement('h3');
        h.innerHTML = child.innerHTML;
        out.push(h);
      } else if (tag === 'P') {
        if (!clean(child.textContent)) return;
        if (child.classList.contains('h5')) {
          // styled lead line -> bold paragraph
          const p = document.createElement('p');
          const strong = document.createElement('strong');
          strong.innerHTML = child.innerHTML;
          p.append(strong);
          out.push(p);
        } else {
          out.push(child);
        }
      } else if (child.classList.contains('accordion')) {
        const block = accordion(child, document);
        if (block) out.push(block);
      } else if (tag === 'DIV') {
        walk(child);
      }
    });
  };
  walk(box);
  return out;
}

export default function parse(element, { document }) {
  let cols = [...element.querySelectorAll(':scope > .grid-half, :scope > [class*="grid-"]')];
  if (!cols.length) cols = [...element.children];
  const nodes = cols.flatMap((col) => stepContent(col.querySelector('.box') || col, document));
  if (!nodes.length) return;
  element.replaceWith(...nodes);
}
