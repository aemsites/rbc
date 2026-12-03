import { createElement } from '../../utils/dom.js';
import fetchLocalPlaceholders from '../../utils/placeholders.js';

/**
 * Scrolls a cards list sideways in a loop (cards (logos, marquee)). The cards are repeated once,
 * hidden from assistive tech, so the strip can loop without a gap; a button pauses it.
 * Visitors who prefer reduced motion get the static list.
 * @param {Element} block The cards block, already decorated into a list
 */
export default async function decorateMarquee(block) {
  const ul = block.querySelector(':scope > ul');
  if (!ul || ul.children.length < 2) return;
  const ph = await fetchLocalPlaceholders();
  const copies = [...ul.children].map((li) => {
    const copy = li.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    copy.querySelectorAll('a, button').forEach((el) => el.setAttribute('tabindex', '-1'));
    return copy;
  });
  ul.append(...copies);
  ul.classList.add('cards-marquee-track');
  ul.style.setProperty('--marquee-items', copies.length);
  const viewport = createElement('div', { class: 'cards-marquee-viewport' });
  ul.replaceWith(viewport);
  viewport.append(ul);
  const pause = ph.pause || 'Pause';
  const play = ph.play || 'Play';
  const button = createElement('button', {
    type: 'button', class: 'cards-marquee-toggle', 'aria-pressed': 'false', 'aria-label': pause,
  });
  button.addEventListener('click', () => {
    const paused = block.classList.toggle('cards-marquee-paused');
    button.setAttribute('aria-pressed', String(paused));
    button.setAttribute('aria-label', paused ? play : pause);
  });
  block.append(button);
}
