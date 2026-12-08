import { createOptimizedPicture } from '../../scripts/aem.js';
import { createElement } from '../../utils/dom.js';
import fetchLocalPlaceholders from '../../utils/placeholders.js';
import { trackHeroPromotion } from '../../scripts/ecommerce-analytics.js';
import { countdownMessage, countdownNow, longDate } from '../../utils/offers.js';
import { swapOnProductSelect } from '../../utils/product-select.js';

const contentImages = (block, sel) => [...block.querySelectorAll(sel)]
  .filter((el) => !el.closest('span.icon'));

const PLAY_ICON = '<svg viewBox="0 0 80 81" aria-hidden="true" focusable="false"><path fill="currentColor" d="M40 .625c-22.091 0-40 17.909-40 40s17.909 40 40 40 40-17.909 40-40-17.909-40-40-40zM40 77.5c-20.333 0-36.875-16.542-36.875-36.875S19.667 3.75 40 3.75s36.875 16.542 36.875 36.875S60.333 77.5 40 77.5zm11.894-35.903L35.406 51.72a.875.875 0 01-1.333-.745v-20.11a.875.875 0 011.328-.748l16.488 9.988a.875.875 0 01.005 1.493z"/></svg>';

function normalizeImage(block) {
  const [img] = contentImages(block, 'img');
  if (!img) return;
  if (img.closest('picture')) {
    img.loading = 'eager';
    img.fetchPriority = 'high';
    return;
  }
  const picture = createOptimizedPicture(img.src, img.alt, true);
  picture.querySelector('img').style.objectPosition = img.style.objectPosition;
  img.replaceWith(picture);
}

// plays once over the whole hero, then fades to reveal the image, copy and a replay button
function introVideo(block) {
  const source = block.querySelector('a[href$=".mp4"]');
  if (!source) return;
  const captions = block.querySelector('a[href$=".vtt"]');
  const content = block.querySelector(':scope > div');

  const video = createElement('video', {
    src: source.href, muted: '', playsinline: '', preload: 'auto',
  });
  // the attribute alone doesn't mute a script-created video for autoplay
  video.muted = true;
  if (captions) {
    const track = createElement('track', {
      kind: 'captions', src: captions.href, srclang: document.documentElement.lang || 'en', default: '',
    });
    video.append(track);
    track.addEventListener('load', () => { track.track.mode = 'showing'; });
  }

  const skip = createElement('button', { type: 'button', class: 'hero-video-skip' }, 'Skip video');
  fetchLocalPlaceholders().then((ph) => { if (ph.skipVideo) skip.textContent = ph.skipVideo; });

  const layer = createElement('div', { class: 'hero-video' }, [video, skip]);

  const play = createElement('button', { type: 'button', class: 'button secondary hero-video-play' }, source.textContent.trim());
  play.insertAdjacentHTML('afterbegin', PLAY_ICON);

  const sourceP = source.closest('p');
  const ctas = [...block.querySelectorAll('p.button-wrapper')].find((p) => p !== sourceP);
  if (ctas) {
    ctas.append(play);
    sourceP.remove();
  } else {
    sourceP.className = 'button-wrapper';
    sourceP.replaceChildren(play);
  }
  captions?.closest('p')?.remove();

  const show = (playing) => {
    block.classList.toggle('video-playing', playing);
    content.inert = playing;
  };
  const end = () => {
    if (!block.classList.contains('video-playing')) return;
    const hadFocus = layer.contains(document.activeElement);
    video.pause();
    show(false);
    if (hadFocus) play.focus({ preventScroll: true });
  };
  const start = () => {
    show(true);
    video.currentTime = 0;
    video.play().then(() => skip.focus({ preventScroll: true })).catch(end);
  };
  video.addEventListener('ended', end);
  video.addEventListener('error', end);
  skip.addEventListener('click', end);
  play.addEventListener('click', start);

  block.classList.add('hero-intro');
  block.prepend(layer);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  show(true);
  // blocked autoplay (low power mode, data saver) falls back to the image and copy
  video.play().catch(() => show(false));
}

// a picture after the heading opens an offer box that runs to its first link line
function offerBox(block) {
  const heading = block.querySelector('.hero-copy > :is(h1, h2, h3, h4)');
  const isPicture = (p) => p.matches('p:has(> :is(picture, img):only-child)');
  let start = heading?.nextElementSibling;
  while (start && !isPicture(start)) start = start.nextElementSibling;
  if (!start) return;
  const group = [start];
  for (let p = start.nextElementSibling; p && !p.classList.contains('button-wrapper'); p = p.nextElementSibling) {
    group.push(p);
    if (p.querySelector('a')) break;
  }
  const box = createElement('div', { class: 'hero-offer' });
  start.before(box);
  box.append(...group);
}

function removeEmpty(node, stop) {
  let current = node;
  while (current && current !== stop && !current.childElementCount && !current.textContent.trim()) {
    const parent = current.parentElement;
    current.remove();
    current = parent;
  }
}

function arrange(block) {
  const row = block.firstElementChild;
  if (!row) return;
  const columns = row.children.length > 1;
  const [picture] = contentImages(block, 'picture');
  if (picture) {
    const parent = picture.parentElement;
    picture.remove();
    removeEmpty(parent, row);
  }

  const [copy = createElement('div'), ...extra] = [...row.children];
  extra.forEach((cell) => {
    copy.append(...cell.childNodes);
    cell.remove();
  });
  copy.classList.add('hero-copy');
  row.append(copy);
  if (!picture) return;

  if (block.classList.contains('split') || columns) {
    row.append(createElement('div', { class: 'hero-media' }, picture));
    if (!block.classList.contains('split')) block.classList.add('hero-columns');
    return;
  }
  block.prepend(picture);
  block.classList.add('hero-backdrop');
}

// the date line's `{date}` becomes the offer's end date, written out; without a date it's dropped
function fillDate(note, ends) {
  const walker = document.createTreeWalker(note, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const text = node.textContent;
    const date = ends ? longDate(ends) : '';
    if (text.includes('{date}')) node.textContent = text.replaceAll('{date}', date);
  }
}

/** In an offer's last week, the `countdown` copy replaces the date line, keeping its clock. */
function applyCountdown(block, template, ends) {
  const note = block.querySelector('.hero-note');
  if (note) fillDate(note, ends);
  const message = countdownMessage(template, ends, countdownNow());
  if (!message) return;
  if (!note) {
    const cta = [...block.querySelectorAll('.hero-copy > .button-wrapper')].pop();
    (cta || block.querySelector('.hero-copy > :is(h1, h2, h3, h4, h5, h6)'))
      ?.after(createElement('p', { class: 'hero-note' }, createElement('em', {}, message)));
    return;
  }
  const holder = note.querySelector(':scope > em') || note;
  const icon = holder.querySelector(':scope > .icon:first-child');
  holder.replaceChildren(...(icon ? [icon, ' '] : []), message);
}

/**
 * The offer's end date comes from the section's `product` (`/products/signature-no-limit`), whose
 * record holds it, or a plain `offer-ends` date (`2027-03-01`), which wins when both are set.
 * A product means loading the product index, so only the date line waits for it, invisible but
 * holding its space, and the rest of the hero shows at once.
 */
function countdown(block) {
  const { countdown: template, offerEnds = '', product = '' } = block.closest('.section')?.dataset || {};
  const ref = product.trim();
  if (offerEnds.trim() || !ref.startsWith('/')) {
    applyCountdown(block, template, offerEnds.trim());
    return;
  }
  const note = block.querySelector('.hero-note');
  note?.classList.add('hero-note-pending');
  import('../../utils/products.js')
    .then(({ getProduct }) => getProduct(ref))
    .catch(() => null)
    .then((record) => applyCountdown(block, template, record?.offerEndDate))
    .finally(() => note?.classList.remove('hero-note-pending'));
}

export default async function decorate(block) {
  normalizeImage(block);
  arrange(block);
  offerBox(block);
  introVideo(block);

  const eyebrow = block.querySelector('h1, h2, h3, h4, h5, h6')?.previousElementSibling;
  if (eyebrow?.tagName === 'P' && !eyebrow.querySelector('a, picture, img')) {
    eyebrow.classList.add('hero-eyebrow');
  }

  // a line led by an icon (the offer clock) is a note even when all its text is a link
  block.querySelectorAll('p.button-wrapper:has(> .icon:first-child)').forEach((p) => {
    p.className = 'hero-note';
    p.querySelectorAll('a.button').forEach((a) => { a.className = ''; });
  });
  block.querySelectorAll('p:not(.hero-eyebrow) > em:only-child').forEach((em) => {
    if (em.textContent.trim() === em.parentElement.textContent.trim()) em.parentElement.classList.add('hero-note');
  });

  // rbcroyalbank.com can put the offer badge after the headings, just above the offer note
  if (!block.querySelector('.hero-eyebrow')) {
    const headings = block.querySelectorAll('.hero-copy > :is(h1, h2, h3, h4, h5, h6)');
    const badge = headings[headings.length - 1]?.nextElementSibling;
    if (badge?.tagName === 'P' && !badge.querySelector('a, picture, img, em')
      && badge.textContent.trim().length <= 40 && badge.nextElementSibling?.classList.contains('hero-note')) {
      badge.classList.add('hero-eyebrow');
      block.classList.add('hero-badge-after');
    }
  }

  block.querySelectorAll('p:has(> em):not(.hero-note, .hero-eyebrow, .button-wrapper)').forEach((p) => {
    if (!p.querySelector('a')) p.classList.add('hero-tagline');
  });
  // swap: one button per account; the picked account's shows
  if (block.classList.contains('swap')) swapOnProductSelect([...block.querySelectorAll('.hero-copy > p.button-wrapper')]);
  countdown(block);
  trackHeroPromotion(block);
  // the first section reveals only once its slides are a carousel, so nothing stacks then collapses
  if (block.classList.contains('carousel')) await (await import('./carousel.js')).default(block);
}
