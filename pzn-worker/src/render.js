import { list } from './config.js';
import { decode } from './session.js';

// section metadata a variant fragment brings along, replacing what the default slot had
const CARRIED = ['promo', 'offer', 'slide-id', 'item', 'background', 'background-mobile', 'preview-title', 'preview-image', 'preview-background', 'offer-ends', 'countdown', 'product'];
// a version's own metadata for building on a base creative, never carried to the slot
const BUILDS_ON = ['extends', 'eyebrow'];

/** Every `pzn-slot` section: its folder (`pzn-fragments`) and explicit `pzn-<variant>` rows. */
export function slotsIn(html) {
  const slots = new Map();
  [...html.matchAll(/<div\b[^>]*\sdata-pzn-slot="([^"]*)"[^>]*>/g)].forEach(([tag, name]) => {
    const slot = { folder: null, variants: {} };
    [...tag.matchAll(/\sdata-pzn-([a-z0-9-]+)="([^"]*)"/g)].forEach(([, key, value]) => {
      const path = value.trim().replace(/\/$/, '');
      if (key === 'fragments') slot.folder = path;
      else if (key !== 'slot' && key !== 'decided' && key !== 'applied') slot.variants[key] = path;
    });
    slots.set(name.trim(), slot);
  });
  return slots;
}

export function fragmentPath(slot, variant) {
  if (!slot || !variant) return null;
  return slot.variants[variant] || (slot.folder ? `${slot.folder}/${variant}` : null);
}

/**
 * The fragments a slot can show, in order: its own variant, then the page-wide banner, so a
 * banner version with no fragment of its own (`prospect-pba-mass-offer-driven`) shows the banner.
 */
export function fragmentPaths(slot, name, slots) {
  return [...new Set([slots[name], slots['*']].map((variant) => fragmentPath(slot, variant)))]
    .filter(Boolean);
}

// each row's link names a tab and its second cell the keys that select it, as tabs.js reads them
async function tabRows(html) {
  const rows = [];
  let cell = null;
  await new HTMLRewriter()
    .on('div[class~="tabs"][class~="sections"] > div > div', {
      element(el) {
        cell = { tab: null, keys: '' };
        el.onEndTag(() => {
          if (cell.tab) rows.push({ tab: cell.tab, activatedBy: [cell.tab] });
          else if (rows.length) {
            const keys = list(cell.keys).filter((k) => k !== 'scroll');
            if (keys.length) rows[rows.length - 1].activatedBy = keys;
          }
          cell = null;
        });
      },
      text(chunk) {
        if (cell && !cell.tab) cell.keys += chunk.text;
      },
    })
    .on('div[class~="tabs"][class~="sections"] > div > div > a[href^="#"]', {
      element(el) {
        if (cell) cell.tab = decode((el.getAttribute('href') || '').slice(1));
      },
    })
    .transform(new Response(html))
    .arrayBuffer();
  return rows;
}

// mirrors tabs.js currentTab, except an unclaimed key is left to the stylesheet's default
export function resolveTab(rows, key) {
  if (!rows || !key) return null;
  if (rows.some((r) => r.tab === key)) return key;
  return rows.find((r) => r.activatedBy.includes(key))?.tab || null;
}

// the alias map lets the head script resolve a #hash to its tab the same way, before first paint
function tabAliasMap(rows) {
  const map = {};
  rows.forEach(({ tab, activatedBy }) => {
    activatedBy.forEach((keyword) => { if (!(keyword in map)) map[keyword] = tab; });
  });
  rows.forEach(({ tab }) => { map[tab] = tab; });
  return map;
}

function tabVisibilityCss(rows, values) {
  const shows = (value, key) => list(value).includes(key);
  return [...new Set(['default', ...rows.map((r) => r.tab)])].map((key) => {
    const kept = values.filter((value) => shows(value, key)).map((value) => `[data-tab="${value}"]`).join(',');
    const scope = `html[data-pzn-tab="${key}"] [data-tab]`;
    return `${kept ? `${scope}:not(${kept})` : scope}{display:none}`;
  }).join('');
}

/** What the page offers to personalize: its slots and, on tab pages, the tab rows. */
export async function pageHints(fetchPlain) {
  const html = await fetchPlain();
  if (html === null) return { slots: new Map(), rows: [], values: [] };
  const values = [...new Set([...html.matchAll(/\sdata-tab="([^"]*)"/g)].map(([, v]) => v))];
  return { slots: slotsIn(html), rows: await tabRows(html), values };
}

/** A fragment's inner HTML and the section metadata on its wrapper. */
export function unwrapFragment(html) {
  const [, attrs = '', inner = html] = /^\s*<div\b([^>]*)>([\s\S]*)<\/div>\s*$/.exec(html) || [];
  const meta = {};
  // section `style` arrives as the wrapper's class, and belongs to the creative like the rest
  const [, classes] = /\sclass="([^"]*)"/.exec(attrs) || [];
  if (classes !== undefined) meta.class = classes;
  [...CARRIED, ...BUILDS_ON].forEach((name) => {
    const [, value] = new RegExp(`\\sdata-${name}="([^"]*)"`).exec(attrs) || [];
    if (value !== undefined) meta[name] = value;
  });
  return { html: inner.trim(), meta };
}

/**
 * A version that names the creative it builds on (`extends`), so the shared message lives once:
 * its `eyebrow` replaces the base's, and its content goes in under the base's headline.
 */
export function extendFragment(base, version) {
  const { extends: _, eyebrow, ...meta } = version.meta;
  let { html } = base;
  if (eyebrow) html = html.replace(/<p>[^<]*<\/p>(\s*<h[1-6]\b)/, `<p>${eyebrow}</p>$1`);
  html = html.replace(/<\/h[1-6]>/, (heading) => `${heading}${version.html}`);
  const classes = [base.meta.class, meta.class].filter(Boolean).join(' ');
  return { html, meta: { ...base.meta, ...meta, ...(classes && { class: classes }) } };
}

/**
 * Streams the page with the decision applied.
 * @param {Response} upstream the EDS page
 * @param {object} opts `inlined` maps slot name → {path, html, meta}; when `decided`, the slots
 *   the sheet gives the worker (`owned`) and the ones it filled are marked settled, so the client
 *   hold skips them and leaves the rest to Express; `payload` becomes `window.pzn`
 */
export function compose(upstream, {
  inlined, decided, owned = new Set(), payload, tab, hints, nonce,
}) {
  const attr = nonce ? ` nonce="${nonce}"` : '';
  const { rows, values } = hints;
  const tabCss = decided && rows.length && values.length ? tabVisibilityCss(rows, values) : '';
  const aliasJson = tabCss ? JSON.stringify(tabAliasMap(rows)) : '';

  return new HTMLRewriter()
    .on('[data-pzn-slot]', {
      element(el) {
        if (!decided) return;
        const slot = (el.getAttribute('data-pzn-slot') || '').trim();
        const hit = inlined.get(slot);
        if (hit || owned.has(slot)) el.setAttribute('data-pzn-decided', '');
        if (!hit) return;
        el.setInnerContent(hit.html, { html: true });
        el.setAttribute('data-pzn-applied', hit.path);
        // the inlined creative reports its own promo and preview, not the default's
        CARRIED.forEach((name) => {
          if (hit.meta[name] !== undefined) el.setAttribute(`data-${name}`, hit.meta[name]);
          else el.removeAttribute(`data-${name}`);
        });
        if (hit.meta.class) el.setAttribute('class', hit.meta.class);
        else el.removeAttribute('class');
      },
    })
    .on('body', {
      element(el) {
        if (tab) el.setAttribute('data-preselect', tab);
        if (!tabCss) return;
        // after parsing, hand the choice to the classes tabs.js owns and drop the edge's rules
        el.onEndTag((end) => end.before(
          `<script${attr}>(function(){var d=document.documentElement,`
          + "t=d.getAttribute('data-pzn-tab');if(!t)return;"
          + "document.querySelectorAll('[data-tab]').forEach(function(s){"
          + "s.classList.toggle('tab-hidden',(s.getAttribute('data-tab')||'').split(',')"
          + '.map(function(x){return x.trim()}).indexOf(t)<0)});'
          + "d.classList.add('tab-js');"
          + "var c=document.getElementById('pzn-tab-css');if(c)c.remove()})();</script>",
          { html: true },
        ));
      },
    })
    .on('html', {
      element(el) {
        if (!tab) return;
        el.setAttribute('class', `${el.getAttribute('class') || ''} tab-js`.trim());
        el.setAttribute('data-pzn-tab', tab);
      },
    })
    .on('head', {
      element(el) {
        if (payload) {
          // `<` escaped so model output can never close the script early
          const json = JSON.stringify(payload).replace(/</g, '\\u003c');
          el.append(`<script${attr}>window.pzn=${json};</script>`, { html: true });
        }
        if (!tabCss) return;
        // a #hash is the visitor's own choice and wins over the segment, before anything paints
        el.append(
          `<style id="pzn-tab-css">${tabCss}</style><script${attr}>(function(){var h=location.hash.slice(1);`
          + 'if(!h)return;try{h=decodeURIComponent(h)}catch(e){}'
          + `var d=document.documentElement;d.setAttribute('data-pzn-tab',(${aliasJson})[h]||'default');`
          + "d.classList.add('tab-js')})();</script>",
          { html: true },
        );
      },
    })
    .transform(upstream);
}
