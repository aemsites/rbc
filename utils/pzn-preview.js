// section metadata a variant fragment brings along, as pzn-worker/src/render.js carries it
const CARRIED = ['promo', 'offer', 'slide-id', 'item', 'background', 'preview-title', 'preview-image', 'preview-background', 'offer-ends', 'countdown', 'product'];
const PANEL_OPEN = 'pzn-preview-open';

/** `?pzn-variant=hero:student,tab:student` → Map; `*` fills every slot (the prospect banner). */
export function previewVariants(params) {
  return new Map(params.getAll('pzn-variant')
    .flatMap((value) => value.split(','))
    .map((pair) => {
      const [slot, ...rest] = pair.split(':');
      return [slot.trim(), rest.join(':').trim()];
    })
    .filter(([slot, variant]) => slot && variant));
}

export function fragmentPath(section, variant) {
  const folder = section.dataset.pznFragments?.trim().replace(/\/$/, '');
  return section.getAttribute(`data-pzn-${variant}`)?.trim()
    || (folder ? `${folder}/${variant}` : null);
}

// the tab a key opens, from the raw tabs block, as tabs.js reads it: a link names the tab and the
// cell beside it lists the other keys that open it
function tabFor(main, key) {
  const rows = [...main.querySelectorAll('.tabs.sections > div')].map((row) => {
    const [label, keys] = [...row.children];
    const href = label?.querySelector('a[href^="#"]')?.getAttribute('href') || '';
    return {
      tab: decodeURIComponent(href.slice(1)),
      keys: (keys?.textContent || '').split(',').map((k) => k.trim()).filter((k) => k && k !== 'scroll'),
    };
  }).filter((row) => row.tab);
  return (rows.find((row) => row.tab === key) || rows.find((row) => row.keys.includes(key)))?.tab;
}

// hides the other tabs' sections before first paint, as the worker's tab CSS does
function preselectTab(main, key) {
  document.body.dataset.preselect = key;
  const tab = tabFor(main, key);
  if (!tab) return;
  document.documentElement.classList.add('tab-js');
  main.querySelectorAll(':scope > div[data-tab]').forEach((section) => {
    const shows = section.dataset.tab.split(',').map((t) => t.trim()).includes(tab);
    section.classList.toggle('tab-hidden', !shows);
  });
}

async function plain(path) {
  const res = await fetch(`${path}.plain.html`);
  if (!res.ok) return null;
  return new DOMParser().parseFromString(await res.text(), 'text/html').body.firstElementChild;
}

/** A version that `extends` a base creative, built as the worker builds it. */
export function extendVersion(base, version) {
  const heading = base.querySelector('h1, h2, h3, h4, h5, h6');
  const label = heading?.previousElementSibling;
  if (version.dataset.eyebrow && label?.matches('p')) label.textContent = version.dataset.eyebrow;
  heading?.after(...version.childNodes);
  base.className = [base.className, version.className].filter(Boolean).join(' ');
  CARRIED.forEach((name) => {
    const value = version.getAttribute(`data-${name}`);
    if (value !== null) base.setAttribute(`data-${name}`, value);
  });
  return base;
}

async function inline(section, path) {
  let wrapper = await plain(path);
  const basePath = wrapper?.dataset.extends;
  const base = basePath?.startsWith('/') ? await plain(basePath) : null;
  if (!wrapper || (basePath && !base)) {
    section.dataset.pznMissing = basePath && wrapper ? basePath : path;
    return;
  }
  if (base) wrapper = extendVersion(base, wrapper);
  section.replaceChildren(...wrapper.childNodes);
  section.dataset.pznApplied = path;
  CARRIED.forEach((name) => {
    const value = wrapper.getAttribute(`data-${name}`);
    if (value === null) section.removeAttribute(`data-${name}`);
    else section.setAttribute(`data-${name}`, value);
  });
  section.className = wrapper.className;
}

/**
 * Puts each previewed variant into its slot before decoration, as the edge worker inlines it,
 * so blocks that read section metadata (the hero carousel, tabs) see the variant.
 * Every slot counts as decided, so Conductrics can't swap over the preview.
 */
export default async function applyPreview(main, params = new URLSearchParams(
  window.location.search,
)) {
  const variants = previewVariants(params);
  if (variants.get('tab')) preselectTab(main, variants.get('tab'));
  await Promise.all([...main.querySelectorAll(':scope > div[data-pzn-slot]')].map((section) => {
    section.dataset.pznDecided = '';
    const variant = variants.get(section.dataset.pznSlot.trim()) || variants.get('*');
    const path = variant && fragmentPath(section, variant);
    return path ? inline(section, path) : null;
  }));
}

async function togglePanel() {
  const { default: toggle } = await import(`${window.hlx.codeBasePath}/tools/pzn-preview/pzn-preview.js`);
  try {
    sessionStorage.setItem(PANEL_OPEN, toggle() ? '1' : '');
  } catch {
    // the panel still works, it just won't reopen itself after a reload
  }
}

/** The sidekick's Personalization button toggles the panel; it reopens itself after a reload. */
export function initPanel() {
  const listen = (sidekick) => sidekick?.addEventListener('custom:pzn-preview', togglePanel);
  const sidekick = document.querySelector('aem-sidekick');
  if (sidekick) listen(sidekick);
  else document.addEventListener('sidekick-ready', () => listen(document.querySelector('aem-sidekick')), { once: true });
  let open = false;
  try {
    open = sessionStorage.getItem(PANEL_OPEN) === '1';
  } catch {
    open = false;
  }
  if (open) togglePanel();
}
