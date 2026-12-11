import { createElement, labelKind } from './dom.js';

export default function decorateOfferBox(label, { stopAtImage = false } = {}) {
  const ends = 'h2, h3, h4, h5, h6, .button-wrapper, p:has(> .icon:first-child)';
  const isEnd = (el) => el.matches(ends)
    || (stopAtImage && el.matches('p:has(> picture:only-child, > img:only-child)') && !el.textContent.trim());
  const next = label.nextElementSibling;
  const link = next?.querySelector('a');
  const aboveLink = link && next.textContent.trim() === link.textContent.trim();
  if (labelKind(label) !== 'promo' || !next || isEnd(next) || aboveLink) return;

  const box = createElement('div', { class: 'offer-box' });
  label.before(box);
  label.className = 'offer-label';
  let sibling = label;
  while (sibling && (sibling === label || !isEnd(sibling))) {
    const following = sibling.nextElementSibling;
    box.append(sibling);
    sibling = following;
  }
}
