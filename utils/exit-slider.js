import { loadCSS } from '../scripts/aem.js';
import { sectionPromotion, trackProduct, trackPromotion } from '../scripts/ecommerce-analytics.js';
import { createElement } from './dom.js';
import { countdownMessage, countdownNow, offerEndsAt } from './offers.js';
import fetchLocalPlaceholders from './placeholders.js';
import { localeRoot } from './locale.js';
import { getProduct } from './products.js';

const VARIANT = /^[a-z0-9-]+$/;
// the Conductrics tactic a slider belongs to: its fragment folder, and how its events are named
const DEFAULT_TACTIC = 'exit-intent';
// as with the hero's countdown, the offer stops showing half an hour before it ends
const CUTOFF_MS = 30 * 60000;
// each unit's size in seconds and its name, which a `countdown-<name>` placeholder translates
const UNITS = [[86400, 'Days'], [3600, 'Hours'], [60, 'Mins'], [1, 'Secs']];

/** An overlay's fragment, in the page's language: <locale>/fragments/pzn/<tactic>/<variant>. */
export const overlayPath = (variant, tactic = DEFAULT_TACTIC) => `${localeRoot()}/fragments/pzn/${tactic}/${variant}`;

const close = (tray, variant, tactic) => {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event: 'overlay_dismiss', overlay_dismiss: { type: 'slider', tactic, variant } });
  tray.classList.remove('exit-slider-open');
  tray.addEventListener('transitionend', () => tray.remove(), { once: true });
  // no transition runs when motion is reduced
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) tray.remove();
};

/**
 * The offer's countdown: its authored label over days, hours, minutes and seconds left.
 * Screen readers get the time to the minute instead of every tick.
 * @returns {{element: Element, start: Function}} start ticks until the cutoff, then calls onEnd
 */
function countdownTimer(label, endsAt, now, placeholders) {
  // a ?countdown-date preview keeps ticking from that day
  const skew = now.getTime() - Date.now();
  const names = UNITS.map(([, name]) => placeholders[`countdown${name}`] || name);
  const values = UNITS.map(() => createElement('span', { class: 'exit-slider-countdown-value' }));
  const timer = createElement('div', { class: 'exit-slider-timer', role: 'timer' }, values.map((value, i) => createElement(
    'span',
    { class: 'exit-slider-countdown-unit', 'aria-hidden': 'true' },
    [value, createElement('span', { class: 'exit-slider-countdown-name' }, names[i])],
  )));
  const element = createElement('div', { class: 'exit-slider-countdown' }, [
    createElement('p', { class: 'exit-slider-countdown-label' }, label),
    timer,
  ]);
  const render = () => {
    const left = endsAt - (Date.now() + skew);
    let seconds = Math.max(0, Math.floor(left / 1000));
    const parts = UNITS.map(([size]) => {
      const value = Math.floor(seconds / size);
      seconds -= value * size;
      return value;
    });
    parts.forEach((value, i) => { values[i].textContent = String(value).padStart(2, '0'); });
    timer.setAttribute('aria-label', parts.slice(0, 3).map((value, i) => `${value} ${names[i]}`).join(' '));
    return left;
  };
  render();
  const start = (onEnd) => {
    const id = setInterval(() => {
      if (!element.isConnected || render() <= CUTOFF_MS) {
        clearInterval(id);
        if (element.isConnected) onEnd();
      }
    }, 1000);
  };
  return { element, start };
}

/**
 * Shows a slider variant from DA as a tray along the bottom of the page: an exit-intent one, or
 * another tactic's (`abandoned-application`) from its own folder. One tray shows at a time.
 * Conductrics decides who sees it and when; this only renders what it names.
 * @param {string} variant The fragment name under /fragments/pzn/<tactic>/
 * @param {string} [tactic] The tactic's folder, `exit-intent` unless named
 */
export default async function showExitSlider(variant, tactic = DEFAULT_TACTIC) {
  if (!VARIANT.test(variant || '') || !VARIANT.test(tactic || '')) return;
  if (document.querySelector('.exit-slider')) return;
  loadCSS(`${window.hlx.codeBasePath}/styles/exit-slider.css`);

  // eslint-disable-next-line import/no-cycle
  const { loadFragment } = await import('../blocks/fragment/fragment.js');
  const [fragment, placeholders] = await Promise.all([
    loadFragment(overlayPath(variant, tactic)),
    fetchLocalPlaceholders(),
  ]);
  const section = fragment?.querySelector(':scope > .section');
  // a `product` reference reports item events: a view, and a select on its page or apply links
  const record = section?.dataset.product && await getProduct(section.dataset.product);
  if (!section?.textContent.trim() || document.querySelector('.exit-slider')) return;

  // a `countdown` row works as the hero's: in the offer's last week, ending from `offer-ends`
  // or the product's end date; past the cutoff the offer is over, so the slider doesn't show
  const { countdown: template = '', offerEnds = '' } = section.dataset;
  const ends = offerEnds.trim() || record?.offerEndDate;
  const now = countdownNow();
  const endsAt = template.trim() ? offerEndsAt(ends) : null;
  if (endsAt && endsAt - now <= CUTOFF_MS) return;
  const label = endsAt && countdownMessage(template, ends, now);
  const countdown = label && countdownTimer(label, endsAt, now, placeholders);

  const nodes = [...section.querySelectorAll(':scope > div > *')];
  const media = nodes.find((node) => node.querySelector('picture, img') && !node.textContent.trim());
  const cta = nodes.findLast((node) => node !== media && node.matches('p')
    && node.querySelector('a') && node.textContent.trim() === node.querySelector('a').textContent.trim());
  const heading = nodes.find((node) => node.matches('h1, h2, h3, h4, h5, h6'));
  const content = createElement('div', { class: 'exit-slider-content' });
  content.append(...nodes.filter((node) => ![media, cta, heading].includes(node)));

  if (heading) {
    heading.id = heading.id || 'exit-slider-title';
    heading.classList.add('exit-slider-heading');
  }
  const tray = createElement('aside', {
    class: 'exit-slider',
    // analytics report the tray's placement (section) by its block name: the tactic
    'data-block-name': tactic,
    ...(heading ? { 'aria-labelledby': heading.id } : { 'aria-label': variant }),
  });
  const dismiss = createElement('button', {
    type: 'button',
    class: 'exit-slider-close',
    'aria-label': placeholders.close || 'Close',
  });
  dismiss.addEventListener('click', () => close(tray, variant, tactic));

  const inner = createElement('div', { class: 'exit-slider-inner' });
  if (media) inner.append(createElement('div', { class: 'exit-slider-media' }, media));
  if (heading) inner.append(heading);
  inner.append(content);
  if (countdown) inner.append(countdown.element);
  if (cta) inner.append(createElement('div', { class: 'exit-slider-cta' }, cta));
  inner.append(dismiss);
  tray.append(inner);
  document.body.append(tray);
  countdown?.start(() => tray.remove());

  const offer = sectionPromotion(section);
  if (offer) trackPromotion(tray, offer, cta?.querySelector('a'), content, media?.querySelector('img') || null);
  if (record) trackProduct(tray, record, { list: tray, listTitle: tactic });

  // the next frame starts the slide-up from below the viewport
  requestAnimationFrame(() => requestAnimationFrame(() => tray.classList.add('exit-slider-open')));
}
