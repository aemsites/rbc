import { createElement, watchStuck } from '../../utils/dom.js';

/**
 * In-page links: every `#id` link in the block, marked current while its section is in view.
 * @param {Element} block The sticky-bar block
 */
function decorateLinks(block) {
  const links = [...block.querySelectorAll('a[href^="#"]')];
  if (!links.length) return false;
  const label = block.dataset.label || 'On this page';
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

/**
 * Offer bar: the authored cells (copy | offer | button) in one row.
 * @param {Element} block The sticky-bar block
 */
function decorateOffer(block) {
  const cells = [...block.querySelectorAll(':scope > div > div')];
  const bar = createElement('div', { class: 'sticky-bar-offer' }, cells.map((cell, i) => {
    const action = i === cells.length - 1 && cell.querySelector('a');
    const part = action ? 'sticky-bar-action' : ['sticky-bar-copy', i === 0 && cells.length > 2 ? 'sticky-bar-lead' : null];
    return createElement('div', { class: part }, [...cell.childNodes]);
  }));
  block.replaceChildren(bar);
}

export default function decorate(block) {
  if (block.classList.contains('offer')) decorateOffer(block);
  else if (!decorateLinks(block)) return;
  const wrapper = block.parentElement;
  watchStuck(wrapper, (above) => {
    const stuck = above && block.offsetParent !== null;
    wrapper.style.minHeight = stuck && !block.classList.contains('offer') ? `${block.offsetHeight}px` : '';
    block.classList.toggle('sticky-bar-stuck', stuck);
  });
}
