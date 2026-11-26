// eslint-disable-next-line import/no-cycle
import showExitSlider, { overlayPath } from './exit-slider.js';

const NAME = /^[a-z0-9-]+$/;
// each type's folder under /fragments/pzn/ when the event names none
const FOLDERS = { modal: 'modals', slider: 'exit-intent' };
const shown = new Set();

const push = (entry) => {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push(entry);
};

/**
 * Closing a modal without following one of its links away (No, close, outside click, Esc)
 * reports `overlay_dismiss`, as a slider's close does. A modal asking "are you a …?" also
 * authors `dismiss | clear-segment`, so declining it clears the segment the visitor was inferred
 * to be in, as RBC's Express modal did.
 * @param {Element} block the open modal
 * @param {object} overlay its `type`, `tactic` and `variant`
 */
function onDismiss(block, overlay) {
  const dialog = block?.querySelector('dialog');
  if (!dialog) return;
  let followed = false;
  dialog.addEventListener('click', (e) => {
    const href = e.target.closest('a[href]')?.getAttribute('href');
    if (href && !href.startsWith('#')) followed = true;
  });
  dialog.addEventListener('close', () => {
    if (followed) return;
    push({ event: 'overlay_dismiss', overlay_dismiss: overlay });
    if (!dialog.querySelector('[data-dismiss="clear-segment"]')) return;
    push({ event: 'visitorSegment', visitorSegment: 'null' });
    try {
      sessionStorage.removeItem('segments_known');
    } catch {
      // storage blocked: nothing was kept to clear
    }
  });
}

// one modal at a time, and each only once per page
async function showModal(variant, tactic) {
  const path = overlayPath(variant, tactic);
  if (shown.has(path) || document.querySelector('.modal dialog[open]')) return;
  shown.add(path);
  const { openModal } = await import(`${window.hlx.codeBasePath}/blocks/modal/modal.js`);
  onDismiss(await openModal(path), { type: 'modal', tactic, variant });
  push({ event: 'pzn_overlay', pznOverlay: 'modal', pznFragment: path });
}

/**
 * Shows what an Express `pzn:overlay` decision names over the page, from
 * /fragments/pzn/<tactic>/<variant> in the page's language. Nothing on the page is authored;
 * Conductrics decides the pages, the visitors and the moment.
 * @param {object} detail the event's detail
 * @param {string} detail.type `modal` or `slider`
 * @param {string} detail.variant the fragment name
 * @param {string} [detail.tactic] the Conductrics tactic, also its folder
 *   (`abandoned-application`); `modals` or `exit-intent` unless named
 */
export default async function showOverlay({ type, variant, tactic } = {}) {
  const folder = tactic ?? FOLDERS[type];
  if (!FOLDERS[type] || !NAME.test(variant || '') || !NAME.test(folder || '')) return;
  if (type === 'modal') await showModal(variant, folder);
  else await showExitSlider(variant, folder);
}
