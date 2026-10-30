/* eslint-disable */
/* global WebImporter */
/**
 * Parser for disclaimers-offers. Base: disclaimers (existing block "Disclaimers").
 * Student-offers template only; the article / newcomer-article templates keep parsers/disclaimers.js
 * (single-cell rows, no markers), which does not fit this page: its table-row markers would become
 * rows of their own.
 * Source: https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html
 *   (section.disclaimer.canadian-students-show)
 *
 * Source shape (block-context/disclaimers-offers/source.html; live page checked too):
 *   section.disclaimer > .section-inner
 *     > p > button.collapse-toggle (label x2 - not imported: the block's toggle label comes from
 *       placeholders, authoring-analysis rc15.1)
 *     > .collapse-content > .collapse-inner > .table-wpr > .table-row (x34, id legal-N on the row or
 *       on its first cell)
 *         > .table-cell (span.offscreen + p.disclaimer "N)")  +  .table-cell (legal copy: p / ol / ul /
 *           table, or bare text and inline nodes separated by <br><br>; legal-11 nests a .table-wpr of
 *           I.-V. sub-items)
 *
 * Output (content/docs/library/blocks/disclaimers.plain.html, blocks/disclaimers/disclaimers.js):
 *   one row per top-level .table-row: marker ("1", "29", "*", "†", "‡", "® / ™") | legal text
 *   Bare text runs become paragraphs; nested I.-V. sub-rows stay inside their note as "I. ..." paragraphs.
 *   The block derives each note's id from its marker (legal-1, legal-asterisk, legal-dagger ...),
 *   matching the page's footnote links.
 *   Notes a product record cites by id get a third cell with that id (as on /bank-accounts), so the
 *   product-summary block (if one is used) can number its markers ("$0 Monthly Fee 2").
 */
// legal text start -> record disclaimer id (text as on the /bank-accounts legal list)
const RECORD_IDS = [
  ['RBC Advantage Banking for students is offered as part of the Commitment on Low-Cost', 'student-low-cost-commitment'],
  ['To be eligible for a monthly fee waiver on your Advantage Banking account', 'student-fee-waiver'],
  ['Subject to credit approval. If you are either i) post-secondary student', 'student-card-rebate'],
  ['An ATM operator surcharge (also called convenience fee) may be charged', 'atm-surcharge'],
];

function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

const BLOCK_TAGS = /^(P|UL|OL|H[1-6]|TABLE|BLOCKQUOTE)$/;

function markerText(cell) {
  const tmp = cell.cloneNode(true);
  tmp.querySelectorAll('.offscreen').forEach((n) => n.remove());
  return clean(tmp.textContent)
    .replace(/\)$/, '')
    .replace(/^®\s*\/\s*TM$/i, '® / ™');
}

/** legal copy -> list of block elements (paragraphs, lists, tables) */
function blockify(cell, document) {
  const out = [];
  let run = null;
  const flush = () => {
    if (run) {
      run.innerHTML = clean(run.innerHTML);
      if (clean(run.textContent) || run.querySelector('img')) out.push(run);
    }
    run = null;
  };
  const visit = (parent) => {
    [...parent.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        if (!n.nodeValue.trim() && !run) return;
        if (!run) run = document.createElement('p');
        run.append(n);
        return;
      }
      if (n.nodeType !== 1) return;
      if (n.classList.contains('offscreen')) return;
      if (n.tagName === 'BR') {
        flush();
      } else if (BLOCK_TAGS.test(n.tagName)) {
        flush();
        // empty <tr></tr> spacers: createBlock's colspan pass also walks nested rows and fails on them
        if (n.tagName === 'TABLE') n.querySelectorAll('tr').forEach((tr) => { if (!tr.children.length) tr.remove(); });
        if (clean(n.textContent) || n.querySelector('img')) out.push(n);
      } else if (n.tagName === 'DIV' && n.classList.contains('table-wpr')) {
        // nested sub-items (I. - V.) -> "I. text" paragraphs
        flush();
        n.querySelectorAll(':scope > .table-row').forEach((row) => {
          const [label, text] = [...row.children];
          const p = document.createElement('p');
          const tmp = document.createElement('span');
          tmp.innerHTML = text ? clean(text.innerHTML) : '';
          const lab = label ? clean(label.textContent) : '';
          if (lab) p.append(document.createTextNode(`${lab} `));
          p.append(...tmp.childNodes);
          if (clean(p.textContent)) out.push(p);
        });
      } else if (n.tagName === 'DIV') {
        flush();
        visit(n);
        flush();
      } else {
        if (!run) run = document.createElement('p');
        run.append(n);
      }
    });
  };
  visit(cell);
  flush();
  return out;
}

export default function parse(element, { document }) {
  const wrapper = element.querySelector('.collapse-inner > .table-wpr') || element.querySelector('.table-wpr');
  const rows = wrapper ? [...wrapper.querySelectorAll(':scope > .table-row')] : [];

  const cells = [];
  rows.forEach((row) => {
    const [labelCell, textCell] = [...row.querySelectorAll(':scope > .table-cell')];
    if (!textCell) return;
    const marker = labelCell ? markerText(labelCell) : '';
    const content = blockify(textCell, document);
    if (!content.length) return;
    if (!marker && cells.length) {
      // unlabelled continuation -> previous note
      cells[cells.length - 1][1].push(...content);
      return;
    }
    const p = document.createElement('p');
    p.textContent = marker;
    cells.push([p, content]);
  });

  if (!cells.length) {
    element.replaceWith(...element.childNodes);
    return;
  }

  cells.forEach((cell) => {
    const text = clean(cell[1].map((n) => n.textContent).join(' '));
    const match = RECORD_IDS.find(([start]) => text.startsWith(start));
    if (!match) return;
    const id = document.createElement('p');
    id.textContent = match[1];
    cell.push(id);
  });

  const block = WebImporter.Blocks.createBlock(document, { name: 'Disclaimers', cells });
  element.replaceWith(block);
}
