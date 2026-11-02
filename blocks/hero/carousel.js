import { loadCSS } from '../../scripts/aem.js';
import { createElement } from '../../utils/dom.js';

const styles = loadCSS(`${window.hlx.codeBasePath}/blocks/hero/carousel.css`);

const INTERVAL = 5000;
const SWIPE = 50;
const IMAGE_RE = /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i;

const TEXT = {
  en: {
    region: 'RBC offers carousel',
    pause: 'Pause carousel',
    resume: 'Resume carousel',
    previous: 'Previous slide',
    next: 'Next slide',
    entering: 'You are entering the RBC offers carousel.',
    preview: (n, title) => `navigation – position ${n} – ${title}`,
    dot: (n) => `Go to slide ${n}`,
  },
  fr: {
    region: 'Carrousel des offres RBC',
    pause: 'Mettre le carrousel en pause',
    resume: 'Reprendre le carrousel',
    previous: 'Diapositive précédente',
    next: 'Diapositive suivante',
    entering: 'Vous entrez dans le carrousel des offres RBC.',
    preview: (n, title) => `navigation – position ${n} – ${title}`,
    dot: (n) => `Aller à la diapositive ${n}`,
  },
};

const isSlide = (el) => el.matches('.section') && el.querySelector(':scope > .hero-wrapper > .hero.carousel');

function previewCard(slide, n, t) {
  const { previewTitle = '', previewImage, previewBackground } = slide.dataset;
  const card = createElement('button', {
    type: 'button',
    class: 'hero-carousel-preview',
    'aria-label': t.preview(n, previewTitle || slide.querySelector('h1, h2, h3')?.textContent.trim() || ''),
  }, [
    previewImage ? createElement('img', { src: previewImage, alt: '' }) : null,
    createElement('span', { class: 'hero-carousel-preview-title' }, previewTitle),
    createElement('span', { class: 'hero-carousel-progress' }),
  ]);
  if (previewBackground) {
    card.style.background = IMAGE_RE.test(previewBackground)
      ? `linear-gradient(to top, #000 0%, transparent 50%), url("${previewBackground}") center / cover`
      : previewBackground;
  }
  return card;
}

function build(first) {
  const main = first.closest('main');
  const slides = [...main.children].filter(isSlide);
  // the personalized slide stands in for a static one that promotes the same thing
  const slot = slides.find((s) => s.dataset.pznSlot);
  const slotId = slot?.dataset.slideId;
  if (slotId) {
    slides.filter((s) => s !== slot && s.dataset.slideId === slotId).forEach((s) => s.remove());
  }
  const live = slides.filter((s) => s.isConnected);
  const lang = (document.documentElement.lang || 'en').toLowerCase().startsWith('fr') ? 'fr' : 'en';
  const t = TEXT[lang];

  const track = createElement('div', { class: 'hero-carousel-slides' });
  const previews = live.map((slide, i) => previewCard(slide, i + 1, t));
  const dots = live.map((_, i) => createElement(
    'button',
    { type: 'button', class: 'hero-carousel-dot', 'aria-label': t.dot(i + 1) },
    createElement('span', { class: 'hero-carousel-progress' }),
  ));
  const pauseButton = (cls) => createElement('button', {
    type: 'button', class: `hero-carousel-pause ${cls}`, 'aria-label': t.pause, 'aria-pressed': 'false',
  });
  const desktopPause = pauseButton('hero-carousel-pause-desktop');
  const mobilePause = pauseButton('hero-carousel-pause-mobile');
  const srPause = createElement(
    'button',
    { type: 'button', class: 'hero-carousel-pause hero-carousel-sr' },
    t.pause,
  );
  const liveRegion = createElement('div', { class: 'hero-carousel-sr', 'aria-live': 'polite' });
  const arrow = (dir, label) => createElement('button', {
    type: 'button', class: `hero-carousel-arrow hero-carousel-${dir}`, 'aria-label': label,
  });
  const prev = arrow('prev', t.previous);
  const next = arrow('next', t.next);

  const region = createElement('div', {
    class: 'hero-carousel', role: 'region', 'aria-label': t.region, 'aria-roledescription': 'carousel',
  }, [
    srPause,
    liveRegion,
    track,
    createElement('div', { class: 'hero-carousel-previews' }, [...previews, desktopPause]),
    createElement('div', { class: 'hero-carousel-controls' }, [
      prev,
      createElement('div', { class: 'hero-carousel-dots', role: 'tablist' }, dots),
      next,
      mobilePause,
    ]),
  ]);
  main.insertBefore(region, live[0]);
  track.append(...live);
  live.forEach((slide) => slide.classList.add('hero-carousel-slide'));

  let index = 0;
  let timer = null;
  let paused = false;
  let pending = null;

  const focusables = 'a[href], button, input, select, textarea, [tabindex]';
  function activate(i) {
    live.forEach((slide, n) => {
      const active = n === i;
      slide.classList.toggle('is-active', active);
      slide.classList.toggle('is-before', n < i);
      slide.classList.toggle('is-after', n > i);
      slide.setAttribute('aria-hidden', String(!active));
      slide.inert = !active;
      slide.querySelectorAll(focusables).forEach((el) => {
        if (active) el.removeAttribute('tabindex'); else el.setAttribute('tabindex', '-1');
      });
    });
    [previews, dots].forEach((set) => set.forEach((el, n) => {
      el.classList.remove('is-active');
      el.setAttribute('aria-current', String(n === i));
      // cancel before re-adding the class, so the bar restarts from zero on every slide
      el.querySelector('.hero-carousel-progress')?.getAnimations().forEach((a) => a.cancel());
    }));
    [previews[i], dots[i]].forEach((el) => el.classList.add('is-active'));
    index = i;
    if (pending === i) {
      pending = null;
      requestAnimationFrame(() => live[i].querySelector('h1, h2, h3')?.focus({ preventScroll: true }));
    }
  }

  function setPaused(value) {
    paused = value;
    clearInterval(timer);
    timer = null;
    if (!paused && live.length > 1) {
      timer = setInterval(() => activate((index + 1) % live.length), INTERVAL);
    }
    region.classList.toggle('is-paused', paused);
    if (!paused) region.classList.remove('is-stopped');
    [desktopPause, mobilePause, srPause].forEach((b) => {
      b.setAttribute('aria-pressed', String(paused));
      b.setAttribute('aria-label', paused ? t.resume : t.pause);
    });
    srPause.textContent = paused ? t.resume : t.pause;
  }

  // a slide the visitor picked stays until they resume; its bar reads as complete, not loading
  function goTo(i) {
    activate((i + live.length) % live.length);
    setPaused(true);
    region.classList.add('is-stopped');
  }

  previews.forEach((card, i) => card.addEventListener('click', () => { pending = i; goTo(i); }));
  dots.forEach((dot, i) => dot.addEventListener('click', () => { pending = i; goTo(i); }));
  prev.addEventListener('click', () => goTo(index - 1));
  next.addEventListener('click', () => goTo(index + 1));
  [desktopPause, mobilePause, srPause].forEach((b) => b.addEventListener('click', () => setPaused(!paused)));
  srPause.addEventListener('blur', () => {
    liveRegion.textContent = '';
    requestAnimationFrame(() => { liveRegion.textContent = t.entering; });
    setTimeout(() => { liveRegion.textContent = ''; }, 4500);
  });
  live.forEach((slide) => slide.querySelectorAll('h1, h2, h3').forEach((h) => { h.tabIndex = -1; }));

  let startX = null;
  let startY = 0;
  const begin = (x, y) => { startX = x; startY = y; };
  const finish = (x, y) => {
    if (startX === null) return;
    const dx = startX - x;
    const dy = startY - y;
    startX = null;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > SWIPE) goTo(dx > 0 ? index + 1 : index - 1);
  };
  const touch = (e) => e.changedTouches[0];
  track.addEventListener('touchstart', (e) => begin(touch(e).screenX, touch(e).screenY), { passive: true });
  track.addEventListener('touchend', (e) => finish(touch(e).screenX, touch(e).screenY), { passive: true });
  track.addEventListener('mousedown', (e) => begin(e.screenX, e.screenY));
  track.addEventListener('mouseup', (e) => finish(e.screenX, e.screenY));
  track.addEventListener('mouseleave', (e) => finish(e.screenX, e.screenY));

  const anchor = parseInt(new URLSearchParams(window.location.search).get('anchor_banner'), 10);
  const start = anchor >= 1 && anchor <= live.length ? anchor - 1 : 0;
  region.style.setProperty('--hero-carousel-interval', `${INTERVAL}ms`);
  document.documentElement.classList.add('hero-carousel-js');
  if (anchor) goTo(start);
  else {
    activate(start);
    setPaused(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
}

let built = false;

export default async function carousel(block) {
  if (built) return;
  built = true;
  await styles;
  build(block.closest('.section'));
}
