import { createElement, watchStuck } from '../../utils/dom.js';
import fetchLocalPlaceholders from '../../utils/placeholders.js';
import { swapOnProductSelect } from '../../utils/product-select.js';

/**
 * In-page links: every `#id` link in the block, marked current while its section is in view.
 * @param {Element} block The sticky-bar block
 * @param {string} label The nav's accessible name
 * @returns {boolean} whether the block had any links
 */
function decorateLinks(block, label) {
  const links = [...block.querySelectorAll('a[href^="#"]')];
  if (!links.length) return false;
  const nav = createElement('nav', { class: 'sticky-bar-nav', 'aria-label': label }, createElement('ul', {}, links.map((a) => {
    a.className = '';
    return createElement('li', {}, a);
  })));
  block.replaceChildren(nav);
  const targets = links.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1))))
    .filter(Boolean);
  if (!targets.length || !('IntersectionObserver' in window)) return true;
  const visible = new Set();
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
    const current = targets.find((t) => visible.has(t));
    links.forEach((a) => {
      if (current && a.hash === `#${current.id}`) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
  }, { rootMargin: '-20% 0px -60% 0px' });
  targets.forEach((t) => observer.observe(t));
  return true;
}

function offerRow(row) {
  const cells = [...row.children];
  return createElement('div', { class: 'sticky-bar-offer' }, cells.map((cell, i) => {
    const action = i === cells.length - 1 && cell.querySelector('a');
    let part = 'sticky-bar-copy';
    if (action) part = 'sticky-bar-action';
    else if (i === 0 && cells.length > 2) part = 'sticky-bar-lead';
    return createElement('div', { class: part }, [...cell.childNodes]);
  }));
}

/**
 * Offer bar: each row (lead | offer line | button) is one account's bar; the first shows until
 * the visitor picks another account.
 * @param {Element} block The sticky-bar block
 */
function decorateOffer(block) {
  const bars = [...block.children].map(offerRow);
  block.replaceChildren(...bars);
  swapOnProductSelect(bars);
}

export default async function decorate(block) {
  const offer = block.classList.contains('offer');
  if (offer) decorateOffer(block);
  else if (!decorateLinks(block, (await fetchLocalPlaceholders()).onThisPage || 'On this page')) return;
  const wrapper = block.parentElement;
  // links dock under the page's sticky title once it is stuck
  const title = offer ? null : document.querySelector('main > .section.sticky-title');
  const top = () => (title?.classList.contains('is-stuck') ? title.getBoundingClientRect().bottom : 0);
  const place = () => {
    block.style.top = block.classList.contains('sticky-bar-stuck') ? `${top()}px` : '';
  };
  watchStuck(wrapper, (above) => {
    const stuck = above && wrapper.offsetParent !== null;
    wrapper.style.minHeight = stuck && !offer ? `${block.offsetHeight}px` : '';
    block.classList.toggle('sticky-bar-stuck', stuck);
    place();
  }, top);
  // the title compacts (and animates) as it sticks, so follow its height rather than one reading
  if (title && window.ResizeObserver) new ResizeObserver(place).observe(title);
}
