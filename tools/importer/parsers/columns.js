/* eslint-disable */
/* global WebImporter */
/**
 * Parser for columns. Base: columns (existing block), no variant -> "Columns".
 * Source: https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html (two instances)
 *
 * Instance 1 - On Campus (main > section:has(#select-campus) > .section-inner > .grid-wpr.eh-wpr):
 *   .grid-wpr > .grid-half > img (campus photo)
 *             > .grid-half > img (On Campus logo), h4, #select-campus > select#branch > option x21,
 *                            div > .campus-branch#branch-<value> (x23) > ... a.branch-link (campus branch)
 *                                  .campus-branch#branch-other > p ("Didn't find your school? ...")
 *   User decision: the school dropdown becomes a plain list of links - one li per <option> (school
 *   name from the option), linked to the matching #branch-<value> panel's a.branch-link. Option
 *   values are missing from the scraped snapshot, so panels are also matched by link text / initials.
 *   Per-campus photos are dropped.
 *
 * Instance 2 - Apple Music (section.cdic__apple-music .apple-music__fitness):
 *   .apple-music__fitness > .copy (h4, p, p > a "How Do I Redeem This?") + .music > img
 *
 * Output (content/docs/library/blocks/columns.plain.html): one row, one cell per column.
 *   On Campus:   photo | logo, h3, ul > li > a (19 schools), p "Didn't find your school? ..." + Branch Locator link
 *   Apple Music: h3, p, p > a | image
 *   Source h4 headings become h3.
 */
const BRANCH_LOCATOR = 'https://maps.rbcroyalbank.com/';

function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function heading3(el, document) {
  const h = document.createElement('h3');
  h.innerHTML = el.innerHTML;
  h.querySelectorAll('span.no-wrap, span:not(.offscreen)').forEach((s) => s.replaceWith(...s.childNodes));
  return h;
}

function initials(name) {
  return name.split(/\s+/).filter((w) => !/^(of|the|and)$/i.test(w)).map((w) => w[0]).join('').toUpperCase();
}

/** On Campus: school <select> -> list of campus branch links */
function campusCells(element, document) {
  const [photoCol, ...rest] = [...element.querySelectorAll(':scope > .grid-half, :scope > div')];
  const mainCol = rest[0] || element;
  const photo = photoCol && photoCol !== mainCol ? photoCol.querySelector('img') : null;

  const content = [];
  const logo = [...mainCol.querySelectorAll(':scope > img')][0];
  if (logo) content.push(logo);
  const h = mainCol.querySelector(':scope > h1, :scope > h2, :scope > h3, :scope > h4');
  if (h) content.push(heading3(h, document));

  const panels = [...mainCol.querySelectorAll('.campus-branch')];
  const panelLink = (panel) => panel && panel.querySelector('a.branch-link, a[href*="maps.rbcroyalbank.com"]');
  const findPanel = (option) => {
    const value = (option.getAttribute('value') || '').trim();
    const name = clean(option.textContent);
    if (value) {
      const byId = panels.find((p) => p.id === `branch-${value}`);
      if (byId) return byId;
    }
    return panels.find((p) => clean(panelLink(p)?.textContent).toLowerCase() === name.toLowerCase())
      || panels.find((p) => clean(panelLink(p)?.textContent) === initials(name))
      || panels.find((p) => {
        const key = p.id.replace(/^branch-/, '');
        return key && name.toLowerCase().split(/\s+/).includes(key);
      });
  };

  const ul = document.createElement('ul');
  let other = null;
  mainCol.querySelectorAll('select option').forEach((option) => {
    const name = clean(option.textContent);
    const value = (option.getAttribute('value') || '').trim();
    if (!name || value === 'default' || /^select your school$/i.test(name)) return;
    if (value === 'other' || /^other$/i.test(name)) {
      other = panels.find((p) => p.id === 'branch-other') || null;
      return;
    }
    const link = panelLink(findPanel(option));
    if (!link) return;
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.setAttribute('href', link.getAttribute('href'));
    a.textContent = name;
    li.append(a);
    ul.append(li);
  });
  if (ul.children.length) content.push(ul);

  if (!other) other = panels.find((p) => p.id === 'branch-other') || null;
  const note = other && [...other.querySelectorAll('p')].find((p) => clean(p.textContent));
  if (note) {
    const p = document.createElement('p');
    p.append(document.createTextNode(`${clean(note.textContent)} `));
    const a = document.createElement('a');
    a.setAttribute('href', BRANCH_LOCATOR);
    a.textContent = 'Branch Locator';
    p.append(a);
    content.push(p);
  }

  return [photo || '', content];
}

/** Generic: each child column -> one cell (headings to h3, paragraphs / lists / images kept) */
function columnCells(element, document) {
  const cols = [...element.children].filter((c) => clean(c.textContent) || c.querySelector('img, picture'));
  return cols.map((col) => {
    const out = [];
    const walk = (parent) => {
      [...parent.children].forEach((child) => {
        const tag = child.tagName;
        if (/^H[1-6]$/.test(tag)) out.push(heading3(child, document));
        else if (tag === 'P' || tag === 'UL' || tag === 'OL') {
          if (clean(child.textContent) || child.querySelector('img, picture')) out.push(child);
        } else if (tag === 'IMG' || tag === 'PICTURE') out.push(child);
        else if (tag === 'A' && clean(child.textContent)) {
          const p = document.createElement('p');
          p.append(child);
          out.push(p);
        } else if (tag === 'DIV') walk(child);
      });
    };
    walk(col);
    return out;
  });
}

export default function parse(element, { document }) {
  const isCampus = !!element.querySelector('#select-campus, select#branch, .campus-branch');
  const row = isCampus ? campusCells(element, document) : columnCells(element, document);
  const cells = [row];

  const block = WebImporter.Blocks.createBlock(document, { name: 'Columns', cells });
  element.replaceWith(block);
}
