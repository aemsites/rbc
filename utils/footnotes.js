import { escapeHtml } from './dom.js';

const NAMES = {
  '*': 'asterisk',
  '**': 'double-asterisk',
  '***': 'triple-asterisk',
  '†': 'dagger',
  '††': 'double-dagger',
  '‡': 'ddagger',
  '~': 'tilde',
  '^': 'carat',
  '+': 'plus',
  '&': 'ampersand',
  '&&': 'double-ampersand',
  '®/™': 'trademark',
};

const LABELS = '.disclaimers > div > div:first-child:not(:only-child), .disclaimers li[data-label]';

export const normalizeLabel = (text) => text.replace(/\s+/g, '').replace(/\)$/, '');

export function legalId(label, tab = 'default') {
  const name = NAMES[label] || label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return tab === 'default' ? `legal-${name}` : `legal-${tab}-${name}`;
}

const REF = /\[\[([^\]]+)\]\]/g;
const splitIds = (value) => String(value || '').split(',').map((id) => id.trim()).filter(Boolean);

// a disclaimer's number differs per page (and per tab), so records name it by id and
// resolveRefLinks numbers it from the list the marker's own tab shows
// plain: when this page doesn't list the id, show the offer page's symbol unlinked (as live does
// on offer badges, whose pill already links to the offer page)
export function footnoteSup(value, page, { plain = false } = {}) {
  const links = splitIds(value)
    .map((id) => `<a data-ref="${escapeHtml(id)}"${page ? ` data-page="${escapeHtml(page)}"` : ''}${plain ? ' data-plain' : ''}></a>`);
  return links.length ? `<sup>${links.join(',')}</sup>` : '';
}

// record text carries markers inline, e.g. "Debits[[debit-count]]: 1 per month"
export const expandRefs = (text, page) => String(text || '')
  .replace(REF, (_, ids) => footnoteSup(ids, page));
export const stripRefs = (text) => String(text || '').replace(REF, '').trim();
export const refIds = (text) => [...String(text || '').matchAll(REF)].map(([, ids]) => ids).join(',');

const tabsOf = (el) => (el.closest('[data-tab]')?.dataset.tab || '').split(',')
  .map((t) => t.trim()).filter(Boolean);

function localLabel(id, tabs, scope = document) {
  const lists = [...scope.querySelectorAll('.disclaimers')].filter((list) => {
    const own = tabsOf(list);
    return !tabs.length || !own.length || own.some((t) => tabs.includes(t));
  });
  const listed = (r) => splitIds(r.children[2]?.textContent).includes(id);
  const row = lists.map((list) => list.querySelector(`li[data-id~="${CSS.escape(id)}"]`)
    || [...list.children].find(listed)).find(Boolean);
  if (!row) return '';
  return row.dataset.label || normalizeLabel(row.firstElementChild.textContent);
}

const remote = new Map();

// id -> label of another page's legal list
function remoteLabels(page) {
  if (!remote.has(page)) {
    remote.set(page, fetch(`${page}.plain.html`)
      .then((resp) => (resp.ok ? resp.text() : ''))
      .then((html) => {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const rows = [...doc.querySelectorAll('.disclaimers > div')].filter((r) => r.children[2]);
        return new Map(rows.flatMap((r) => splitIds(r.children[2].textContent)
          .map((id) => [id, normalizeLabel(r.firstElementChild.textContent)])));
      })
      .catch(() => new Map()));
  }
  return remote.get(page);
}

// true when this page's legal list carries every id in a comma-separated list
export const pageLists = (value, tabs = []) => {
  const ids = splitIds(value);
  return ids.length > 0 && ids.every((id) => localLabel(id, tabs));
};

// Prefer this tab's legal list, then link a symbol on the record's page in a new tab.
// Plain refs show the remote symbol without linking an already-linked offer badge.
export async function resolveRefLinks(root) {
  const pending = [...root.querySelectorAll('a[data-ref]')];
  const sups = new Set(pending.map((a) => a.closest('sup')).filter(Boolean));
  const scope = root.closest('main') || document;
  // a popup numbers only from its own legal list; an inline fragment without one uses the page's
  const fallback = scope !== document && !scope.querySelector('.disclaimers');
  await Promise.all(pending.map(async (a) => {
    const { ref: id, page } = a.dataset;
    const local = localLabel(id, tabsOf(a), scope) || (fallback ? localLabel(id, tabsOf(a)) : '');
    if (local) {
      a.className = 'footnote';
      a.dataset.label = local;
      a.href = `#${legalId(local)}`;
      a.textContent = local;
    } else {
      const remoteLabel = page?.startsWith('/') ? (await remoteLabels(page)).get(id) : '';
      // another page's numbers collide with this page's; only symbols mean the same everywhere
      const label = /^\d+$/.test(remoteLabel || '') ? '' : remoteLabel;
      if (label && 'plain' in a.dataset) {
        a.closest('sup')?.classList.add('footnote-plain');
        a.replaceWith(label);
        return;
      }
      if (label) {
        a.className = 'footnote';
        a.href = `${page}#${legalId(label)}`;
        a.textContent = label;
        a.target = '_blank';
        a.rel = 'noopener';
      } else {
        // eslint-disable-next-line no-console
        console.warn(`disclaimer "${id}" is not listed on this page${page ? ` (record ${page})` : ''}`);
        a.remove();
        return;
      }
    }
    delete a.dataset.ref;
    delete a.dataset.page;
  }));
  sups.forEach((sup) => {
    // two ids can share one row; show its number once
    const links = [...sup.querySelectorAll('a')]
      .filter((a, i, all) => all.findIndex((b) => b.getAttribute('href') === a.getAttribute('href')) === i);
    // plain symbols only: leave them as text
    if (!links.length && sup.textContent.replace(/[\s,]/g, '')) return;
    // labels are numbered per page, so a record's ref order can come out as "3,2"
    if (links.every((a) => /^\d+$/.test(a.textContent))) links.sort((a, b) => a.textContent - b.textContent);
    if (!links.length) sup.remove();
    else sup.replaceChildren(...links.flatMap((a, i) => (i ? [',', a] : [a])));
  });
}

const isNote = (sup) => sup.parentElement.tagName === 'P' && sup.parentElement.firstChild === sup;

function localNotes(cell) {
  if (!cell) return new Set();
  return new Set([...cell.querySelectorAll('p > sup:first-child')].filter(isNote)
    .map((sup) => normalizeLabel(sup.textContent)));
}

function linkSup(sup, labels, skip) {
  const tokens = sup.textContent.split(',').map(normalizeLabel);
  if (!tokens.some((t) => labels.has(t) && !skip.has(t))) return;
  const parts = tokens.map((token) => {
    if (!labels.has(token) || skip.has(token)) return token;
    const a = document.createElement('a');
    a.href = `#${legalId(token)}`;
    a.className = 'footnote';
    a.dataset.label = token;
    a.textContent = token;
    return a;
  });
  sup.replaceChildren(...parts.flatMap((p, i) => (i ? [',', p] : [p])));
}

function reveal(li) {
  li.closest('details').open = true;
  li.scrollIntoView({ behavior: 'smooth', block: 'center' });
  li.focus({ preventScroll: true });
  // lazy images above can load mid-scroll and push the row back out of view
  const scroller = li.closest('.modal-content');
  (scroller || window).addEventListener('scrollend', () => {
    const { top, bottom } = li.getBoundingClientRect();
    const view = scroller?.getBoundingClientRect() || { top: 0, bottom: window.innerHeight };
    if (top < view.top || bottom > view.bottom) li.scrollIntoView({ block: 'center' });
  }, { once: true });
}

// tabbed pages repeat labels per tab, so resolve against the rows the visitor can see;
// a link inside a modal uses the modal's own rows before the page's behind it
function visibleRow(link) {
  const selector = `.disclaimers li[data-label="${CSS.escape(link.dataset.label)}"]`;
  const visible = (root) => [...root.querySelectorAll(selector)].find((li) => !li.closest('.tab-hidden'));
  const dialog = link.closest('dialog');
  return (dialog && visible(dialog)) || visible(document);
}

// "View legal disclaimers" (product rail) links to #legal-disclaimers: open the list the
// visitor can see and bring it into view
function revealList() {
  const details = [...document.querySelectorAll('.disclaimers details')]
    .find((d) => !d.closest('.tab-hidden'));
  if (!details) return false;
  details.open = true;
  details.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return true;
}

function isOtherPageLegal(a) {
  const url = new URL(a.href, window.location);
  const legal = url.hash.startsWith('#legal-') || url.searchParams.has('legal');
  return legal && url.pathname !== window.location.pathname;
}

document.addEventListener('click', (e) => {
  if (e.target.closest('a[href="#legal-disclaimers"]') && revealList()) {
    e.preventDefault();
    return;
  }
  const link = e.target.closest('a.footnote, .disclaimers a[href^="#legal-"]');
  if (link && isOtherPageLegal(link)) return;
  const li = link && (link.classList.contains('footnote')
    ? visibleRow(link) : document.getElementById(link.hash.slice(1)));
  if (!li?.matches('.disclaimers li[data-label]')) return;
  e.preventDefault();
  reveal(li);
});

export function revealLegalHash() {
  const { hash, search } = window.location;
  const legacy = new URLSearchParams(search).get('legal');
  const id = legacy ? `legal-${legacy}` : hash.slice(1);
  const li = id.startsWith('legal-') ? document.getElementById(id) : null;
  if (li?.closest('.disclaimers')) reveal(li);
}

/**
 * Turns authored [[id]] markers under root into footnote refs, left for resolveRefLinks.
 * @param {Element} root the content to scan
 * @param {string} [page] record page to fall back to when this page doesn't list an id
 * @param {string} [skip] selector for content whose markers are left alone
 * @returns {number} how many text nodes carried markers
 */
export function expandAuthoredRefs(root, page, skip = '.disclaimers') {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.textContent.includes('[[') && !node.parentElement.closest(skip)) nodes.push(node);
  }
  nodes.forEach((node) => {
    const template = document.createElement('template');
    template.innerHTML = expandRefs(escapeHtml(node.textContent), page);
    node.replaceWith(template.content);
  });
  return nodes.length;
}

export default function linkFootnotes(root) {
  // product cards resolve their rows' markers against each row's product page
  if (expandAuthoredRefs(root, undefined, '.disclaimers, .cards.product')) resolveRefLinks(root);
  root.querySelectorAll('sup a[href], a[href]:has(> sup)').forEach((a) => {
    if (!isOtherPageLegal(a)) return;
    a.target = '_blank';
    a.rel = 'noopener';
  });

  const labels = new Set([...root.querySelectorAll(LABELS), ...document.querySelectorAll(LABELS)]
    .map((el) => el.dataset.label || normalizeLabel(el.textContent)));
  if (!labels.size) return;
  root.querySelectorAll('sup').forEach((sup) => {
    if (sup.closest('.disclaimers, a') || sup.querySelector('a') || sup.matches('.footnote-plain') || isNote(sup)) return;
    linkSup(sup, labels, localNotes(sup.closest('.block > div > div, .default-content-wrapper')));
  });
}
