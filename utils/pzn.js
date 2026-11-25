import { fragmentPath, isModalPath } from './pzn-slots.js';

const DECISION_TIMEOUT_MS = 2000;
// a variant fires within ~200ms of the agent script loading, even on throttled mobile
const AGENTS_GRACE_MS = 300;

const filling = new Set();
const opened = new Set();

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

/**
 * A modal asking "are you a …?" authors `dismiss | clear-segment`: declining it (No, close,
 * outside click, Esc) clears the segment the visitor was inferred to be in, as RBC's Express
 * modal did; following one of its links away does not.
 * @param {Element} block the open modal
 */
function clearSegmentOnDismiss(block) {
  const dialog = block?.querySelector('dialog');
  if (!dialog?.querySelector('[data-dismiss="clear-segment"]')) return;
  let followed = false;
  dialog.addEventListener('click', (e) => {
    const href = e.target.closest('a[href]')?.getAttribute('href');
    if (href && !href.startsWith('#')) followed = true;
  });
  dialog.addEventListener('close', () => {
    if (followed) return;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: 'visitorSegment', visitorSegment: 'null' });
    try {
      sessionStorage.removeItem('segments_known');
    } catch {
      // storage blocked: nothing was kept to clear
    }
  });
}

// a modal covers the page rather than swapping part of it, so it opens whenever its decision
// arrives, once per slot
async function openSlotModal(section, name, path) {
  if (opened.has(section)) return;
  opened.add(section);
  const { openModal } = await import(`${window.hlx.codeBasePath}/blocks/modal/modal.js`);
  clearSegmentOnDismiss(await openModal(path));
  report(name, path);
}

// Conductrics variations fire this instead of editing markup; targeting stays in Conductrics.
// Control arms and untargeted visitors fire nothing, so they get the default after the grace.
// Once a slot shows its default, later decisions are dropped so the hero never swaps.
window.addEventListener('pzn:fragment', (e) => {
  const { slot, variant } = e.detail || {};
  const section = slot && document.querySelector(`main .section[data-pzn-slot="${CSS.escape(slot)}"]`);
  if (!section) return;
  const path = variant ? fragmentPath(section, variant) : section.getAttribute('data-pzn-fragment');
  if (isModalPath(path)) {
    openSlotModal(section, slot, path);
    return;
  }
  if (!section.classList.contains('pzn-loading')) return;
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

// Express's slider variations name a variant, and other tactics their folder
// (`location: 'abandoned-application'`); targeting, trigger and capping stay in Express
window.addEventListener('pzn:exit-slider', (e) => {
  const { variant, location } = e.detail || {};
  if (variant) import('./exit-slider.js').then(({ default: showExitSlider }) => showExitSlider(variant, location));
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
