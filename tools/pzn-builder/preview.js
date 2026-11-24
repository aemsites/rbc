import { loadSections } from '../../scripts/aem.js';
import { decorateMain } from '../../scripts/scripts.js';

const main = document.querySelector('main');
main.addEventListener('click', (e) => {
  if (e.target.closest('a')) e.preventDefault();
});

/**
 * Renders a hero section with the site's own code, beside the page's legal list so markers number.
 * @param {string} sectionHtml the version on its base, as one section
 * @param {string} legalHtml the page's disclaimers block, or ''
 */
async function render(sectionHtml, legalHtml) {
  main.innerHTML = `${sectionHtml}${legalHtml ? `<div>${legalHtml}</div>` : ''}`;
  decorateMain(main);
  await loadSections(main);
}

let queue = Promise.resolve();
window.pznBuilder = {
  render: (...args) => {
    queue = queue.catch(() => {}).then(() => render(...args));
    return queue;
  },
};
