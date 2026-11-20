import { loadSections } from '../../scripts/aem.js';
import { decorateMain } from '../../scripts/scripts.js';
import { fetchProducts } from '../../utils/products.js';

const main = document.querySelector('main');
main.addEventListener('click', (e) => {
  if (e.target.closest('a')) e.preventDefault();
});

// resolveRefLinks removes a marker it can't number and swaps a plain one for its symbol
function removedRefs(records) {
  return records.flatMap(({ removedNodes, addedNodes }) => [...removedNodes]
    .filter((node) => node.matches?.('a[data-ref]'))
    .map((a) => ({ id: a.dataset.ref, page: a.dataset.page || '', shown: addedNodes.length > 0 })));
}

/**
 * Renders a cards block beside a legal list with the site's own code.
 * @param {string} blockHtml cards block markup
 * @param {string} legalHtml the destination page's disclaimers block, or ''
 * @returns {Promise<object>} the dropped, plain and linked markers
 */
async function render(blockHtml, legalHtml) {
  const records = [];
  const observer = new MutationObserver((list) => records.push(...list));
  main.innerHTML = `<div>${blockHtml}</div>${legalHtml ? `<div>${legalHtml}</div>` : ''}`;
  observer.observe(main, { childList: true, subtree: true });
  decorateMain(main);
  await loadSections(main);
  records.push(...observer.takeRecords());
  observer.disconnect();
  const refs = removedRefs(records);
  const linked = [...main.querySelectorAll('.cards a.footnote[target]')]
    .map((a) => ({ label: a.textContent, page: new URL(a.href).pathname }));
  return {
    dropped: refs.filter((ref) => !ref.shown),
    plain: refs.filter((ref) => ref.shown),
    linked,
  };
}

let queue = Promise.resolve();
window.cardBuilder = {
  render: (...args) => {
    queue = queue.catch(() => {}).then(() => render(...args));
    return queue;
  },
  products: fetchProducts,
};
