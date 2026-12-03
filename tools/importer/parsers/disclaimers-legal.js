/* eslint-disable */
/* global WebImporter */
/**
 * Parser for numbered legal disclaimers. Base: disclaimers (existing custom EDS block).
 * Source: VIP bank-account pages, e.g. emergency-fund-calculator.html, offer landing pages.
 *
 * Source shape:
 *   section.disclaimer > .section-inner > p > button.collapse-toggle
 *     > .collapse-content > .collapse-inner > .table-wpr
 *       > .table-row[id="legal-<x>"] > .table-cell (marker, e.g. "1)" / "*" / "†") + .table-cell (copy)
 *   Rows without a marker cell become unnumbered notes; plain p/ul in .collapse-inner too.
 *
 * Output (matches blocks/disclaimers/disclaimers.js): one row per note,
 *   marker | text [| id], where id is the source row's legal-<x> suffix when it isn't the marker.
 */
import LEGAL_IDS from '../vip-legal-ids.js';

const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();

// keep in sync with the generator of vip-legal-ids.js
export const legalKey = (text) => text.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”«»]/g, '"')
  .replace(/[^a-z0-9àâçéèêëîïôûùüÿœ]+/g, ' ').trim().slice(0, 90);

/** The id of the known note this copy matches: exact opening text, else >= 75% shared opening words. */
export function matchId(known, text) {
  const key = legalKey(text);
  if (known[key]) return known[key];
  const words = new Set(key.split(' ').slice(0, 14));
  let best = null;
  let score = 0;
  Object.entries(known).forEach(([k, id]) => {
    const other = k.split(' ').slice(0, 14);
    const shared = other.filter((w) => words.has(w)).length / Math.max(words.size, other.length);
    if (shared > score) { score = shared; best = id; }
  });
  return score >= 0.75 ? best : '';
}

function marker(text) {
  return clean(text).replace(/^legal disclaimer footnote\s*/i, '').replace(/^d[ée]ni de responsabilit[ée].*?(?=\S+\)?$)/i, '').replace(/\)$/, '').trim();
}

function copyCell(document, cell) {
  const div = document.createElement('div');
  const blocks = [...cell.childNodes].filter((n) => n.nodeType === 1 && /^(P|UL|OL|TABLE|DIV)$/.test(n.tagName));
  if (!blocks.length) {
    const p = document.createElement('p');
    p.append(...cell.childNodes);
    p.innerHTML = p.innerHTML.trim();
    div.append(p);
  } else {
    let run = null;
    [...cell.childNodes].forEach((n) => {
      if (n.nodeType === 1 && /^(P|UL|OL|TABLE|DIV)$/.test(n.tagName)) {
        run = null;
        div.append(n);
      } else if (clean(n.textContent) || (n.nodeType === 1 && n.tagName !== 'BR')) {
        if (!run) { run = document.createElement('p'); div.append(run); }
        run.append(n);
      }
    });
  }
  return div;
}

export default function parse(element, { document, params }) {
  const french = /\/fr\//.test(params?.originalURL || '');
  const known = LEGAL_IDS[french ? 'fr' : 'en'] || {};
  const overrides = params?.legalIds || {};
  const rows = [];
  const inner = element.querySelector('.collapse-inner') || element.querySelector('.collapse-content') || element;
  const tableRows = [...inner.querySelectorAll('.table-row')];
  if (tableRows.length) {
    tableRows.forEach((row) => {
      const cells = [...row.querySelectorAll(':scope > .table-cell')];
      if (!cells.length) return;
      const [first, ...rest] = cells;
      const label = rest.length ? marker(first.textContent) : '';
      const copy = copyCell(document, rest.length ? rest[rest.length - 1] : first);
      if (!clean(copy.textContent)) return;
      const sourceId = (row.id || '').replace(/^legal-/, '');
      const id = overrides[label] || matchId(known, copy.textContent)
        || (sourceId && !/^(\d+|dagger|ddagger|star|asterisk|[a-z])$/i.test(sourceId) ? sourceId : '');
      if (!label) {
        rows.push([copy]);
      } else if (id && id !== label) {
        rows.push([label, copy, id]);
      } else {
        rows.push([label, copy]);
      }
    });
  } else {
    [...inner.children].forEach((child) => {
      if (/^(P|UL|OL)$/.test(child.tagName) && clean(child.textContent) && !child.querySelector('button')) rows.push([child]);
    });
  }
  if (!rows.length) {
    element.remove();
    return;
  }
  const block = WebImporter.Blocks.createBlock(document, { name: 'Disclaimers', cells: rows });
  element.replaceWith(block);
}
