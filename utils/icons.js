import { createElement } from './dom.js';

const ICON_CODE = /:([a-z][a-z0-9-]*):/;
const SKIP = 'code, pre, script, style, textarea';

/**
 * Turns authored `:icon-name:` codes into `<span class="icon icon-icon-name">`.
 * Edge Delivery already does this when it renders a page; this covers markup
 * that skipped that step, such as pages served straight from local HTML.
 * @param {Element} element The container to scan
 */
export default function convertIconCodes(element) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (ICON_CODE.test(node.nodeValue) && !node.parentElement?.closest(SKIP)
      ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach((node) => {
    const parts = node.nodeValue.split(ICON_CODE);
    node.replaceWith(...parts.map((part, i) => (i % 2
      ? createElement('span', { class: `icon icon-${part}` })
      : part)).filter((part) => part !== ''));
  });
}
