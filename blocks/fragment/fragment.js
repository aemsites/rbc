/*
 * Fragment Block
 * Include content on a page as a fragment.
 * https://www.aem.live/developer/block-collection/fragment
 */

// eslint-disable-next-line import/no-cycle
import {
  decorateExternalLinks,
  decorateMain,
} from '../../scripts/scripts.js';

import {
  loadSections,
} from '../../scripts/aem.js';
import { decorateRates } from '../../utils/rates.js';

/**
 * Loads a fragment.
 * @param {string} path The path to the fragment
 * @param {Object} [options] Fragment context
 * @param {string} [options.tab] Host section tabs used to resolve legal references
 * @returns {HTMLElement} The root element of the fragment
 */
export async function loadFragment(path, { tab } = {}) {
  if (path && path.startsWith('/') && !path.startsWith('//')) {
    const resp = await fetch(`${path}.plain.html`);
    if (resp.ok) {
      const main = document.createElement('main');
      main.innerHTML = await resp.text();
      if (tab) main.dataset.tab = tab;

      // reset base path for media to fragment base
      const resetAttributeBase = (tag, attr) => {
        main.querySelectorAll(`${tag}[${attr}^="./media_"]`).forEach((elem) => {
          elem[attr] = new URL(elem.getAttribute(attr), new URL(path, window.location)).href;
        });
      };
      resetAttributeBase('img', 'src');
      resetAttributeBase('source', 'srcset');

      decorateMain(main);
      await loadSections(main);
      decorateExternalLinks(main);
      decorateRates(main);
      return main;
    }
  }
  return null;
}

export default async function decorate(block) {
  const link = block.querySelector('a');
  const path = link ? link.getAttribute('href') : block.textContent.trim();
  const fragment = await loadFragment(path, { tab: block.closest('.section')?.dataset.tab });
  if (!fragment) return;

  const wrapper = block.closest('.fragment-wrapper');
  const section = wrapper.closest('.section');

  if (section && section.children.length === 1) {
    // fragment is the ONLY child of its section; replace the whole section
    // which tab shows the section is the host page's call, so it carries over
    const { tab } = section.dataset;
    if (tab) {
      fragment.querySelectorAll(':scope > .section').forEach((fragSection) => {
        fragSection.dataset.tab = tab;
        fragSection.classList.toggle('tab-hidden', section.classList.contains('tab-hidden'));
      });
    }
    section.replaceWith(...fragment.childNodes);
  } else {
    // fragment shares section with other children; flatten children into it
    fragment.querySelectorAll(':scope > .section').forEach((fragSection) => {
      [...fragSection.childNodes].forEach((child) => wrapper.before(child));
    });
    wrapper.remove();
  }
}
