import { createElement } from '../../utils/dom.js';

// Carousel (Flip): each row is one card, front | back, all cards navy (the Cards (Tile) navy
// theme). A picture opening the front cell is art drawn above the copy; one ending it fills the
// card behind the copy. "Explore More" turns the card over; the back's own button turns it back.
const THEME = 'tile-navy';

const isPicture = (el) => el?.matches('p:has(> :is(picture, img):only-child), picture, img');

const headingsToTitles = (cell) => {
  cell.querySelectorAll('h2, h3, h4, h5, h6').forEach((heading) => {
    const title = createElement('p', { class: ['tile-title', heading.tagName.toLowerCase()], id: heading.id || null });
    title.append(...heading.childNodes);
    heading.replaceWith(title);
  });
};

// an italic-only first paragraph is a pill ("LIMITED TIME OFFER"), as on tiles
const markPill = (cell) => {
  const first = cell.firstElementChild?.tagName === 'P' && isPicture(cell.firstElementChild)
    ? cell.firstElementChild.nextElementSibling : cell.firstElementChild;
  const em = first?.tagName === 'P' && first.firstElementChild;
  if (em?.tagName === 'EM' && first.textContent.trim() === em.textContent.trim()) first.className = 'tile-pill';
};

function face(side, cell) {
  return createElement('div', { class: ['flip-card-face', `flip-card-${side}`, 'tile', THEME] }, cell);
}

export default function decorateFlipCard(slide, row, { id, ph }) {
  // extra cells (e.g. an older style cell) are ignored
  const [front = createElement('div'), back = createElement('div')] = [...row.children];

  // front: art above the copy, or a photo behind it
  const content = createElement('div', { class: 'flip-card-content' });
  const art = isPicture(front.firstElementChild) ? front.firstElementChild : null;
  const background = isPicture(front.lastElementChild) && front.lastElementChild !== art
    ? front.lastElementChild : null;
  [art, background].forEach((picture) => picture?.remove());
  content.append(...front.childNodes);
  headingsToTitles(content);

  const backId = `${id}-back`;
  const explore = createElement('button', {
    type: 'button', class: 'flip-card-toggle', 'aria-expanded': 'false', 'aria-controls': backId,
  }, createElement('span', {}, ph.exploreMore || 'Explore More'));
  content.append(explore);

  const frontFace = face('front', [
    art && createElement('div', { class: 'flip-card-art' }, art),
    background && createElement('div', { class: 'flip-card-background' }, background),
    content,
  ].filter(Boolean));
  if (background) frontFace.classList.add('flip-card-photo');

  // back: the offer details, then the button that turns the card back
  const details = createElement('div', { class: 'flip-card-content' }, [...back.childNodes]);
  headingsToTitles(details);
  markPill(details);
  const turnBack = createElement('button', {
    type: 'button',
    class: 'flip-card-toggle flip-card-return',
    'aria-controls': backId,
    'aria-label': ph.flipCardBack || 'Back to the front of the card',
  });
  const backFace = face('back', [details, turnBack]);
  backFace.id = backId;
  backFace.setAttribute('tabindex', '-1');
  backFace.inert = true;

  const inner = createElement('div', { class: 'flip-card-inner' }, [frontFace, backFace]);
  slide.classList.add('flip-card');
  slide.replaceChildren(inner);

  const turn = (flipped) => {
    slide.classList.toggle('flipped', flipped);
    frontFace.inert = flipped;
    backFace.inert = !flipped;
    explore.setAttribute('aria-expanded', flipped);
    (flipped ? backFace : explore).focus({ preventScroll: true });
  };
  explore.addEventListener('click', () => turn(true));
  turnBack.addEventListener('click', () => turn(false));
  backFace.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') turn(false);
  });
}
