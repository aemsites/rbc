/* eslint-disable */
/* global WebImporter */

/**
 * Transformer: RBC student offers page (template "student-offers") popups -> /modals/ fragments.
 * Must run before student-offers-cleanup.js, which removes every .popup_wrapper.
 *
 * Selectors verified against migration-work/cleaned.html:
 *   button.modal_ADVSD_open      "Discover More Features"  -> #modal_ADVSD  (features tables + own legal list)
 *   button.redeem-modal_open     "How Do I Redeem This?"   -> #redeem-modal (4 numbered steps)
 *
 * beforeTransform: each popup becomes a fragment document, collected on payload.params.fragments
 * ([{ path, element }]) for import-student-offers.js to return beside the page; its trigger
 * becomes a link to the fragment, which the site opens as a modal. The columns-orange parser
 * picks the features link up from .view-additional-detail.
 *
 * Fragment shapes follow the existing /modals/ pages:
 *   features (as /modals/sig-features): h2, Table (striped, no header, bordered), h3 "Optional
 *     Services", second table | --- | the popup's section.disclaimer, left for the import script
 *     to parse with disclaimers-offers. Footnote markers stay plain <sup> numbers that refer to
 *     the modal's own list.
 *   redeem (as /modals/how-to-get-this-offer): h2, one ":numN: step" paragraph per step.
 */

// fragment path per page language; FR reuses the redeem fragment its author had already made
const MODALS = [
  {
    trigger: 'button.modal_ADVSD_open', modal: '#modal_ADVSD', build: features,
    path: { en: '/modals/adv-students-features', fr: '/fr/modals/adv-students-features' },
  },
  {
    trigger: 'button.redeem-modal_open', modal: '#redeem-modal', build: redeem,
    path: { en: '/modals/how-to-redeem-apple-music', fr: '/fr/modals/apple-music-offer' },
  },
];

// source tooltip popup -> key in the site's tooltips sheet; tooltips without a key are dropped.
// The site leaves out a tooltip whose key has no sheet row yet.
const TOOLTIPS = {
  tooltip2: 'virtual-visa-debit',
  tooltip3: 'rewards-points-table',
};

function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

/** innerHTML with offscreen labels, comments and tooltip buttons resolved, whitespace collapsed */
function inlineHtml(el, document) {
  const tmp = el.cloneNode(true);
  tmp.querySelectorAll('.offscreen').forEach((n) => n.remove());
  tmp.querySelectorAll('button.tooltip-trigger').forEach((btn) => {
    const key = TOOLTIPS[([...btn.classList].find((c) => /_open$/.test(c)) || '').replace(/_open$/, '')];
    if (!key) {
      btn.remove();
      return;
    }
    const a = document.createElement('a');
    a.setAttribute('href', `#tooltip-${key}`);
    a.textContent = '?';
    btn.replaceWith(a);
  });
  // footnote links scroll to the modal's own list: keep the marker as plain text
  tmp.querySelectorAll('sup a').forEach((a) => a.replaceWith(document.createTextNode(clean(a.textContent))));
  tmp.querySelectorAll('a[href]').forEach((a) => {
    a.classList.remove('newwindow-link');
    const href = a.getAttribute('href');
    if (/^\//.test(href)) a.setAttribute('href', href.replace(/\.html?(?=$|[?#])/i, '').replace(/\/index(?=$|[?#])/i, ''));
  });
  const walker = document.createTreeWalker(tmp, 128 /* NodeFilter.SHOW_COMMENT */);
  const comments = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) comments.push(n);
  comments.forEach((c) => c.remove());
  return clean(tmp.innerHTML).replace(/\s+(<sup)/g, '$1').replace(/<sup>\s*,\s*<\/sup>/g, ',');
}

function para(document, html) {
  const p = document.createElement('p');
  p.innerHTML = html;
  return p;
}

function heading(document, level, el) {
  const h = document.createElement(`h${level}`);
  h.textContent = clean(el.textContent);
  return h;
}

function table(document, source) {
  const cells = [...source.querySelectorAll('tr')]
    .map((tr) => [...tr.children].map((td) => para(document, inlineHtml(td, document))))
    .filter((row) => row.length && row.some((p) => clean(p.textContent)));
  return WebImporter.Blocks.createBlock(document, { name: 'Table (striped, no header, bordered)', cells });
}

function features(modal, document) {
  const root = document.createElement('div');
  const titles = [...modal.querySelectorAll('h4')].filter((h) => !h.closest('section.disclaimer'));
  const tables = [...modal.querySelectorAll('table')].filter((t) => !t.closest('section.disclaimer'));
  tables.forEach((t, i) => {
    if (titles[i]) root.append(heading(document, i ? 3 : 2, titles[i]));
    root.append(table(document, t));
  });
  // the legal list stays source markup; import-student-offers.js runs the disclaimers parser on it
  const legal = modal.querySelector('section.disclaimer');
  if (legal) root.append(document.createElement('hr'), legal);
  return root;
}

function redeem(modal, document) {
  const root = document.createElement('div');
  const title = modal.querySelector('#modal-title, h3, h2');
  if (title) root.append(heading(document, 2, title));
  modal.querySelectorAll('.step-container').forEach((step, i) => {
    const text = [...step.querySelectorAll('p')].map((p) => inlineHtml(p, document)).join(' ');
    if (clean(text)) root.append(para(document, `:num${i + 1}: ${text}`));
  });
  return root;
}

function triggerLink(document, href, label) {
  const p = document.createElement('p');
  const a = document.createElement('a');
  a.setAttribute('href', href);
  a.textContent = label;
  p.append(a);
  return p;
}

export default function transform(hookName, element, payload) {
  if (hookName !== 'beforeTransform') return;
  const document = (payload && payload.document) || element.ownerDocument;
  const params = (payload && payload.params) || {};
  params.fragments = params.fragments || [];
  let lang = 'en';
  try { lang = /^\/fr(\/|$)/.test(new URL(params.originalURL).pathname) ? 'fr' : 'en'; } catch (e) { /* default en */ }

  MODALS.forEach(({ trigger, modal: selector, path: paths, build }) => {
    const path = paths[lang];
    const modal = element.querySelector(selector);
    const buttons = [...element.querySelectorAll(trigger)];
    if (!modal || !buttons.length) return;
    params.fragments.push({ path, element: build(modal, document) });
    buttons.forEach((btn) => {
      const label = clean(btn.textContent.replace(/\(opens modal window\)/i, '')) || clean(btn.textContent);
      btn.replaceWith(triggerLink(document, path, label));
    });
  });
}
