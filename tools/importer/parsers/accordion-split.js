/* eslint-disable */
/* global WebImporter */
/**
 * Parser for accordion-split. Base: accordion (existing block), variant "split" -> "Accordion (split)".
 * Source: https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html (#faqsSet)
 *
 * Source shape (block-context/accordion-split/source.html):
 *   #faqsSet.accordion > .grid-wpr > .grid-half x2 (left / right column)
 *     > .accordion-panel x7 > button.collapse-toggle (question)
 *                            + .collapse-content > .collapse-inner (answer: p, ul.numbered-list, ul, links)
 *
 * Output (content/docs/library/blocks/accordion.plain.html, Accordion (Split)):
 *   14 rows: question | answer. Rows are interleaved row-major (L1, R1, L2, R2, ...) because the split
 *   variant assigns rows to columns by i % 2, which reproduces the source's two columns.
 *   ul.numbered-list becomes an <ol>.
 */
function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function answerContent(inner, document) {
  if (!inner) return [];
  inner.querySelectorAll('.offscreen, .is-content').forEach((n) => n.remove());
  inner.querySelectorAll('ul.numbered-list').forEach((ul) => {
    const ol = document.createElement('ol');
    ol.append(...ul.childNodes);
    ul.replaceWith(ol);
  });
  // a lone <p> inside a list item -> inline content
  inner.querySelectorAll('li > p:only-child').forEach((p) => p.replaceWith(...p.childNodes));

  const out = [];
  let run = null;
  [...inner.childNodes].forEach((n) => {
    const isBlock = n.nodeType === 1 && /^(P|UL|OL|H[1-6]|TABLE|BLOCKQUOTE|DIV)$/.test(n.tagName);
    if (isBlock) {
      run = null;
      if (n.tagName === 'DIV') {
        const p = document.createElement('p');
        p.innerHTML = clean(n.innerHTML);
        if (clean(p.textContent)) out.push(p);
      } else if (clean(n.textContent) || n.querySelector('img')) out.push(n);
    } else if (n.nodeType === 1 || (n.nodeType === 3 && n.nodeValue.trim())) {
      if (!run) {
        run = document.createElement('p');
        out.push(run);
      }
      run.append(n);
    }
  });
  return out.filter((n) => clean(n.textContent) || n.querySelector('img'));
}

function panelRow(panel, document) {
  const toggle = panel.querySelector('.collapse-toggle, button');
  const inner = panel.querySelector('.collapse-inner') || panel.querySelector('.collapse-content');
  const question = document.createElement('p');
  if (toggle) {
    toggle.querySelectorAll('.offscreen').forEach((n) => n.remove());
    question.innerHTML = clean(toggle.innerHTML);
  }
  return [question, answerContent(inner, document)];
}

export default function parse(element, { document }) {
  let columns = [...element.querySelectorAll('.grid-half')]
    .map((col) => [...col.querySelectorAll('.accordion-panel')]);
  if (!columns.length || columns.every((c) => !c.length)) {
    columns = [[...element.querySelectorAll('.accordion-panel')]];
  }

  // interleave row-major: L1, R1, L2, R2, ...
  const ordered = [];
  const max = Math.max(...columns.map((c) => c.length));
  for (let i = 0; i < max; i += 1) {
    columns.forEach((col) => {
      if (col[i]) ordered.push(col[i]);
    });
  }

  const cells = ordered.map((panel) => panelRow(panel, document))
    .filter(([q, a]) => clean(q.textContent) || a.length);

  const block = WebImporter.Blocks.createBlock(document, { name: 'Accordion (split)', cells });
  element.replaceWith(block);
}
