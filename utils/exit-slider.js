import { getMetadata, loadCSS } from '../scripts/aem.js';
import { sectionPromotion, trackProduct, trackPromotion } from '../scripts/ecommerce-analytics.js';
import { createElement } from './dom.js';
import fetchLocalPlaceholders from './placeholders.js';
import { getProduct, ROOTS } from './products.js';

const VARIANT = /^[a-z0-9-]+$/;

/** The variant's fragment, in the page's language: /fragments/pzn/exit-slider/<variant>. */
export const sliderPath = (variant) => `${ROOTS[getMetadata('lang')] || '/'}fragments/pzn/exit-slider/${variant}`;

const close = (tray, variant) => {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event: 'exit_slider_dismiss', exit_slider: variant });
  tray.classList.remove('exit-slider-open');
  tray.addEventListener('transitionend', () => tray.remove(), { once: true });
  // no transition runs when motion is reduced
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) tray.remove();
};

/**
 * Shows an exit-intent variant from DA as a tray along the bottom of the page.
 * Conductrics decides who sees it and when; this only renders what it names.
 * @param {string} variant The fragment name under /fragments/pzn/exit-slider/
 */
export default async function showExitSlider(variant) {
  if (!VARIANT.test(variant || '') || document.querySelector('.exit-slider')) return;
  loadCSS(`${window.hlx.codeBasePath}/styles/exit-slider.css`);

  // eslint-disable-next-line import/no-cycle
  const { loadFragment } = await import('../blocks/fragment/fragment.js');
  const [fragment, placeholders] = await Promise.all([
    loadFragment(sliderPath(variant)),
    fetchLocalPlaceholders(),
  ]);
  const section = fragment?.querySelector(':scope > .section');
  // a `product` reference reports item events: a view, and a select on its page or apply links
  const record = section?.dataset.product && await getProduct(section.dataset.product);
  if (!section?.textContent.trim() || document.querySelector('.exit-slider')) return;

  const nodes = [...section.querySelectorAll(':scope > div > *')];
  const media = nodes.find((node) => node.querySelector('picture, img') && !node.textContent.trim());
  const cta = nodes.findLast((node) => node !== media && node.matches('p')
    && node.querySelector('a') && node.textContent.trim() === node.querySelector('a').textContent.trim());
  const content = createElement('div', { class: 'exit-slider-content' });
  content.append(...nodes.filter((node) => node !== media && node !== cta));

  const heading = content.querySelector('h1, h2, h3, h4, h5, h6');
  if (heading) heading.id = heading.id || 'exit-slider-title';
  const tray = createElement('aside', {
    class: 'exit-slider',
    'data-block-name': 'exit-slider',
    ...(heading ? { 'aria-labelledby': heading.id } : { 'aria-label': variant }),
  });
  const dismiss = createElement('button', {
    type: 'button',
    class: 'exit-slider-close',
    'aria-label': placeholders.close || 'Close',
  });
  dismiss.addEventListener('click', () => close(tray, variant));

  const inner = createElement('div', { class: 'exit-slider-inner' });
  if (media) inner.append(createElement('div', { class: 'exit-slider-media' }, media));
  inner.append(content);
  if (cta) inner.append(createElement('div', { class: 'exit-slider-cta' }, cta));
  inner.append(dismiss);
  tray.append(inner);
  document.body.append(tray);

  const offer = sectionPromotion(section);
  if (offer) trackPromotion(tray, offer, cta?.querySelector('a'), content, media?.querySelector('img') || null);
  if (record) trackProduct(tray, record, { list: tray, listTitle: 'exit-slider' });

  // the next frame starts the slide-up from below the viewport
  requestAnimationFrame(() => requestAnimationFrame(() => tray.classList.add('exit-slider-open')));
}
