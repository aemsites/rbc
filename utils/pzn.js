import { fragmentPath } from './pzn-slots.js';

const DECISION_TIMEOUT_MS = 2000;
// a variant fires within ~200ms of the agent script loading, even on throttled mobile
const AGENTS_GRACE_MS = 300;

const filling = new Set();

function reveal(section) {
  section.classList.remove('pzn-loading');
}

function revealAll() {
  document.querySelectorAll('main .section.pzn-loading').forEach(reveal);
}

const report = (name, path) => {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event: 'pzn_fragment', pznSlot: name, pznFragment: path });
};

// a section with `pzn-slot` metadata is a named spot; its authored content is the default, and an
// experience swaps in its `pzn-<variant>` row, else that variant in its `pzn-fragments` folder
async function fill(section, name, path) {
  // eslint-disable-next-line import/no-cycle
  const { loadFragment } = await import('../blocks/fragment/fragment.js');
  const fragment = await loadFragment(path);
  if (!fragment || !section.classList.contains('pzn-loading')) return;
  section.replaceChildren(...[...fragment.querySelectorAll(':scope > .section')]
    .flatMap((part) => [...part.childNodes]));
  section.dataset.pznApplied = path;
  report(name, path);
}

// Conductrics variations fire this instead of editing markup; targeting stays in Conductrics.
// Control arms and untargeted visitors fire nothing, so they get the default after the grace.
// Once a slot shows its default, later decisions are dropped so the hero never swaps.
window.addEventListener('pzn:fragment', (e) => {
  const { slot, variant } = e.detail || {};
  const section = slot && document.querySelector(`main .section[data-pzn-slot="${CSS.escape(slot)}"]`);
  if (!section?.classList.contains('pzn-loading')) return;
  const path = variant ? fragmentPath(section, variant) : section.getAttribute('data-pzn-fragment');
  if (!path) {
    reveal(section);
    return;
  }
  filling.add(section);
  fill(section, slot, path).finally(() => {
    filling.delete(section);
    reveal(section);
  });
});

// modals and sliders float over the page, so Express names them outright and nothing on the
// page is authored; targeting, trigger and capping stay in Express
window.addEventListener('pzn:overlay', (e) => {
  import('./pzn-overlay.js').then(({ default: showOverlay }) => showOverlay(e.detail));
});

window.addEventListener('pzn:agents-loaded', () => setTimeout(() => {
  document.querySelectorAll('main .section.pzn-loading').forEach((s) => {
    if (!filling.has(s)) reveal(s);
  });
}, AGENTS_GRACE_MS));

window.addEventListener('consent.update', (e) => {
  if (!e.detail?.consented) revealAll();
});

setTimeout(revealAll, DECISION_TIMEOUT_MS);

// the edge worker already decided and inlined; this only reports what it chose
if (window.pzn) import('./pzn-analytics.js').then(({ default: reportDecision }) => reportDecision());
