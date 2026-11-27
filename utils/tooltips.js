import { getMetadata } from '../scripts/aem.js';
import { createElement } from './dom.js';
import { marketRoot } from './locale.js';
import fetchLocalPlaceholders, { SHEETS } from './placeholders.js';

let tooltips;
let count = 0;

function fetchTooltips() {
  tooltips = tooltips || fetch(`${marketRoot()}/tooltips.json`)
    .then((resp) => (resp.ok ? resp.json() : {}))
    .then((json) => {
      const rows = Array.isArray(json.data)
        ? json.data
        : (json[SHEETS[getMetadata('lang')]] || json.data || {}).data || [];
      return new Map(rows.map((row) => [row.Key, row]));
    })
    .catch(() => new Map());
  return tooltips;
}

async function fill(button, popover, key) {
  const [tips, ph] = await Promise.all([fetchTooltips(), fetchLocalPlaceholders()]);
  const tip = tips.get(key);
  if (!tip) {
    button.replaceWith(button.classList.contains('tooltip-icon') ? '' : button.textContent);
    popover.remove();
    return;
  }
  if (button.classList.contains('tooltip-icon')) {
    button.setAttribute('aria-label', tip.Title || ph.moreInformation || 'More information');
  }
  // tip.Text is authored HTML from the AEM sheet — same trust as page copy.
  // If the sheet authoring pipeline changes to accept untrusted input,
  // sanitize here with DOMPurify.
  popover.innerHTML = `${tip.Title ? `<strong>${tip.Title}</strong> ` : ''}${tip.Text}`;
  popover.prepend(createElement('button', {
    type: 'button',
    class: 'tooltip-close',
    'aria-label': ph.close || 'Close',
    popovertarget: popover.id,
    popovertargetaction: 'hide',
  }));
}

const openTooltips = () => [...document.querySelectorAll('.tooltip[popover]')]
  .filter((tip) => tip.matches(':popover-open'));

const hide = (tip) => {
  try { tip.hidePopover(); } catch { /* already closed or detached */ }
};

// Native light dismiss is unreliable once content re-renders or embedded
// webviews swallow clicks, so enforce one-open and outside/Esc dismissal.
function listen() {
  if (listen.done) return;
  listen.done = true;
  document.addEventListener('toggle', (e) => {
    if (e.newState !== 'open' || !e.target.matches?.('.tooltip[popover]')) return;
    openTooltips().filter((tip) => tip !== e.target).forEach(hide);
  }, true);
  document.addEventListener('click', (e) => {
    const trigger = e.target.closest?.('.tooltip-trigger');
    openTooltips()
      .filter((tip) => !tip.contains(e.target) && trigger?.getAttribute('popovertarget') !== tip.id)
      .forEach(hide);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') openTooltips().forEach(hide);
  });
}

export default function decorateTooltips(main) {
  listen();
  main.querySelectorAll('a[href^="#tooltip-"]').forEach((a) => {
    count += 1;
    const id = `tooltip-${count}`;
    const key = a.getAttribute('href').slice('#tooltip-'.length);
    const icon = a.textContent.trim() === '?';
    const button = createElement('button', {
      type: 'button',
      class: ['tooltip-trigger', icon && 'tooltip-icon'],
      'data-tooltip-key': key,
      popovertarget: id,
      style: `anchor-name: --${id}`,
    }, icon ? '' : a.textContent);
    const popover = createElement('span', {
      id, popover: '', role: 'tooltip', class: 'tooltip', style: `position-anchor: --${id}`,
    });
    a.replaceWith(button, popover);
    fill(button, popover, key);
  });
}
