/* eslint-disable */
/* global WebImporter */
/**
 * Parser for accordion-qualify. Base: accordion (existing block) -> "Accordion".
 * Source: https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html
 *   (main > div.more-toggle: the "How do I qualify?" toggle)
 *
 * Source shape (migration-work/cleaned.html):
 *   div.more-toggle > button[data-target="#more-cs"] "How do I qualify?"
 *   main > section#more-cs.collapse (hidden until the toggle opens it)
 *     > .section-inner > h2 "How do I qualify?" + ul.check-list > li x4
 *
 * Output (content/docs/library/blocks/accordion.plain.html): one accordion item (row) with
 *   2 cells: title cell = the toggle label | content cell = the checklist.
 *   Live's toggle opens a hidden panel; a one-item accordion is the library's equivalent.
 *   The panel's own heading repeats the toggle label, so it is not imported.
 */
function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

export default function parse(element, { document }) {
  const toggle = element.querySelector('button, a');
  const target = (toggle && toggle.getAttribute('data-target')) || '#more-cs';
  const panel = document.querySelector(target) || document.querySelector('#more-cs');
  const list = panel ? panel.querySelector('ul, ol') : null;
  if (!list) return;

  // title cell
  const title = document.createElement('p');
  title.textContent = clean(toggle ? toggle.textContent : '') || clean(panel.querySelector('h2, h3')?.textContent) || 'How do I qualify?';

  // content cell
  const ul = document.createElement(list.tagName.toLowerCase());
  list.querySelectorAll(':scope > li').forEach((li) => {
    const item = document.createElement('li');
    item.innerHTML = clean(li.innerHTML);
    if (clean(item.textContent)) ul.append(item);
  });

  const cells = [[title, ul]];
  const block = WebImporter.Blocks.createBlock(document, { name: 'Accordion', cells });
  element.replaceWith(block);
}
