// shared by the page, the preview panel and the edge worker, so they agree on who owns a slot

const list = (value) => String(value || '').split(',').map((v) => v.trim()).filter(Boolean);
const canonical = (path) => path.replace(/(.)\/$/, '$1');

// the prospect test and engine put their banner in the hero, the only slot with prospect fragments
const BANNER_ROWS = ['prospect-test', 'prospect-engine'];

/**
 * The page slot a `/pzn-config` row's `slot` column gives the worker.
 * @param {string} slot the row's slot column
 * @returns {string} the section's `pzn-slot` name
 */
export function ownedSlot(slot) {
  const name = String(slot || 'hero').trim();
  return BANNER_ROWS.includes(name) ? 'hero' : name;
}

/**
 * Slots a page's `/pzn-config` rows give the worker; Express may personalize any other slot.
 * Rows count once they name an agent in any column, whichever deployment it is for.
 * @param {object} json the sheet as EDS serves it
 * @param {string} path the page path
 * @returns {Set<string>} slot names
 */
export function ownedSlots(json, path) {
  const sheet = (Array.isArray(json?.data) && json.data)
    || json?.data?.data || json?.[json?.[':names']?.[0]]?.data || [];
  const page = canonical(path);
  return new Set(sheet
    .filter((row) => list(row.page).map(canonical).includes(page)
      && Object.entries(row).some(([key, value]) => /(^|-)agent$/.test(key) && String(value).trim()))
    .map((row) => ownedSlot(row.slot)));
}

/** A `/modals/` fragment opens over the page, as links to one do, instead of filling its slot. */
export const isModalPath = (path) => Boolean(path?.startsWith('/') && path.includes('/modals/'));

/**
 * A slot whose folder or variant rows are `/modals/` fragments: nothing in the page swaps,
 * so it never holds the page behind a spinner.
 * @param {Element} section the slot section
 */
export const isModalSlot = (section) => [...section.attributes]
  .some(({ name, value }) => /^data-pzn-(?!slot$)/.test(name)
    && isModalPath(`${value.trim().replace(/\/$/, '')}/`));

/**
 * The fragment a slot shows for a variant: its own `pzn-<variant>` row, else that variant
 * in its `pzn-fragments` folder.
 * @param {Element} section the slot section
 * @param {string} variant the variant name
 * @returns {string|null} the fragment path
 */
export function fragmentPath(section, variant) {
  const folder = section.dataset.pznFragments?.trim().replace(/\/$/, '');
  return section.getAttribute(`data-pzn-${variant}`)?.trim()
    || (folder ? `${folder}/${variant}` : null);
}
