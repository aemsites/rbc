import { createElement } from '../../utils/dom.js';
import fetchLocalPlaceholders from '../../utils/placeholders.js';
import swipeTable from '../../utils/table-swipe.js';

// a table in an answer arrives as plain rows; its first row is the header, as in the table block
function promoteHeader(table) {
  const first = table.rows[0];
  if (!first || table.tHead) return;
  [...first.cells].forEach((cell) => {
    if (cell.tagName === 'TH') return;
    cell.replaceWith(createElement('th', { scope: 'col' }, [...cell.childNodes]));
  });
  table.createTHead().append(first);
}

// the source site's collapse: answers slide open and closed rather than snapping
const DURATION = 350;
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');

function animateItem(details) {
  const summary = details.querySelector(':scope > summary');
  const body = details.querySelector(':scope > .accordion-item-body');
  let animation = null;
  summary.addEventListener('click', (e) => {
    // a click mid-slide reverses it from wherever it is
    const closing = details.open && !details.classList.contains('closing');
    if (!closing) {
      details.closest('.accordion')?.querySelectorAll('.accordion-item[open]:not(.closing) > summary')
        .forEach((other) => other !== summary && other.click());
    }
    if (REDUCED_MOTION.matches) return;
    e.preventDefault();
    const shut = { height: '0px', paddingBottom: '0px' };
    // a closed item's answer isn't laid out, so its measured height is stale
    const from = details.open
      ? { height: `${body.getBoundingClientRect().height}px`, paddingBottom: getComputedStyle(body).paddingBottom }
      : shut;
    animation?.cancel();
    details.classList.toggle('closing', closing);
    details.open = true;
    body.classList.add('accordion-item-sliding');
    const open = { height: `${body.scrollHeight}px`, paddingBottom: getComputedStyle(body).paddingBottom };
    animation = body.animate([from, closing ? shut : open], { duration: DURATION, easing: 'ease' });
    animation.onfinish = () => {
      animation = null;
      body.classList.remove('accordion-item-sliding');
      details.classList.remove('closing');
      if (closing) details.open = false;
    };
  });
}

function hideNonLinkContent(node) {
  [...node.childNodes].forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      const span = createElement('span', { 'aria-hidden': 'true' });
      child.replaceWith(span);
      span.append(child);
    } else if (child.nodeType === Node.ELEMENT_NODE && !child.matches('a[href]')) {
      if (child.querySelector('a[href]')) hideNonLinkContent(child);
      else child.setAttribute('aria-hidden', 'true');
    }
  });
}

function buildItem(row, legalLabel) {
  const summary = createElement('summary', { class: 'accordion-item-label' });
  summary.append(...row.children[0].childNodes);
  const titleRefs = [...summary.querySelectorAll('sup a[href]')];

  const body = row.children[1] || createElement('div');
  body.className = 'accordion-item-body';

  let title;
  if (titleRefs.length) {
    // The visible title overlays a layout-identical summary, keeping links outside the disclosure.
    title = createElement('div', { class: 'accordion-item-title accordion-item-label' }, [...summary.childNodes]);
    const copy = title.cloneNode(true);
    copy.querySelectorAll('a[href]').forEach((link) => link.replaceWith(...link.childNodes));
    summary.setAttribute('aria-label', title.textContent.trim());
    summary.append(...copy.childNodes);
    titleRefs.forEach((link) => {
      if (legalLabel && !link.hasAttribute('aria-label')) {
        link.setAttribute('aria-label', `${legalLabel} ${link.textContent.trim() || link.dataset.label || ''}`.trim());
      }
    });
    hideNonLinkContent(title);
  }

  const details = document.createElement('details');
  details.className = 'accordion-item';
  details.append(summary, body);
  animateItem(details);

  if (!title) return details;
  return createElement('div', { class: 'accordion-item-row has-legal-refs' }, [title, details]);
}

export default async function decorate(block) {
  const rows = [...block.children];
  const toggleAt = rows.findIndex((row) => row.children.length === 1);
  const more = toggleAt < 0 ? null : document.createElement('div');
  const needsLegalLabel = rows.some((row, i) => i !== toggleAt
    && row.children[0]?.querySelector('sup a[href]:not([aria-label])'));
  const hasTables = !!block.querySelector('table');
  const ph = needsLegalLabel || hasTables ? await fetchLocalPlaceholders() : {};
  if (needsLegalLabel && !ph.legalDisclaimers) {
    console.warn('Missing placeholder: legal-disclaimers');
  }

  rows.forEach((row, i) => {
    if (i === toggleAt) return;
    const item = buildItem(row, ph.legalDisclaimers);
    if (more && i > toggleAt) {
      more.append(item);
      row.remove();
    } else {
      row.replaceWith(item);
    }
  });

  if (block.classList.contains('split')) {
    [block, more].filter(Boolean).forEach((parent) => {
      const cols = [0, 1].map(() => Object.assign(document.createElement('div'), { className: 'accordion-col' }));
      const items = [...parent.children]
        .filter((item) => item.matches('.accordion-item, .accordion-item-row'));
      const half = Math.ceil(items.length / 2);
      items.forEach((item, i) => cols[i < half ? 0 : 1].append(item));
      parent.prepend(...cols);
    });
  }

  // tables in answers page through their columns when they don't all fit the panel
  const tables = [...block.querySelectorAll('.accordion-item-body table')];
  tables.forEach(promoteHeader);
  if (tables.length) {
    const labels = { previous: ph.previousColumn, next: ph.nextColumn };
    tables.forEach((table) => swipeTable(table, labels));
  }

  if (!more) return;

  more.className = 'accordion-more';
  more.id = `accordion-more-${Math.random().toString(36).slice(2, 8)}`;
  more.hidden = true;

  const toggle = document.createElement('button');
  toggle.className = 'accordion-toggle';
  toggle.type = 'button';
  const toggleLabel = document.createElement('span');
  toggleLabel.textContent = rows[toggleAt].textContent.trim();
  toggle.append(toggleLabel);
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', more.id);
  toggle.addEventListener('click', () => {
    more.hidden = !more.hidden;
    toggle.setAttribute('aria-expanded', String(!more.hidden));
  });

  rows[toggleAt].replaceWith(toggle, more);
}
