// covers the 400–900ms first-view decision with margin
const DECISION_TIMEOUT_MS = 3000;

function reveal(section) {
  section.classList.remove('pzn-loading');
}

function revealAll() {
  document.querySelectorAll('main .section.pzn-loading').forEach(reveal);
}

// a section with `pzn-slot` metadata is a named spot; its authored content is the default,
// and its `pzn-<variant>` rows hold the fragment paths an experience can swap in
async function fill(section, name, variant) {
  const path = section.getAttribute(`data-pzn-${variant || 'fragment'}`);
  if (!path) return;
  // eslint-disable-next-line import/no-cycle
  const { loadFragment } = await import('../blocks/fragment/fragment.js');
  const fragment = await loadFragment(path);
  if (!fragment) return;
  section.replaceChildren(...[...fragment.querySelectorAll(':scope > .section')]
    .flatMap((part) => [...part.childNodes]));
  section.dataset.pznApplied = path;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event: 'pzn_fragment', pznSlot: name, pznFragment: path });
}

// Conductrics variations fire this instead of editing markup; targeting stays in Conductrics.
// A control arm fires it with a variant that has no row, which keeps and reveals the default.
window.addEventListener('pzn:fragment', (e) => {
  const { slot, variant } = e.detail || {};
  const section = slot && document.querySelector(`main .section[data-pzn-slot="${CSS.escape(slot)}"]`);
  if (section) fill(section, slot, variant).finally(() => reveal(section));
});

window.addEventListener('consent.update', (e) => {
  if (!e.detail?.consented) revealAll();
});

setTimeout(revealAll, DECISION_TIMEOUT_MS);
