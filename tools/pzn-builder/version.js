import { escapeHtml } from '../../utils/dom.js';
import { blockTable } from '../card-builder/block.js';
import { extendVersion } from '../../utils/pzn-preview.js';

const lines = (text) => String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
const row = (cells) => `<div>${cells.map((cell) => `<div>${cell}</div>`).join('')}</div>`;

/**
 * What goes under the base's headline: one paragraph per line, or one checkmark bullet per line.
 * `[[id]]` legal markers pass through for the page to number.
 */
export function contentHtml({ text, bullets }) {
  const items = lines(text).map(escapeHtml);
  if (!items.length) return '';
  return bullets ? `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>` : items.map((i) => `<p>${i}</p>`).join('');
}

/** The version as a page's plain HTML has it: its content, then its section metadata. */
export function versionHtml({
  base, eyebrow, text, bullets,
}) {
  const meta = [['extends', escapeHtml(base)]];
  if (eyebrow?.trim()) meta.push(['eyebrow', escapeHtml(eyebrow.trim())]);
  if (bullets && lines(text).length) meta.push(['style', 'checklist']);
  return {
    content: contentHtml({ text, bullets }),
    metadata: `<div class="section-metadata">${meta.map(([k, v]) => row([`<p>${k}</p>`, `<p>${v}</p>`])).join('')}</div>`,
  };
}

/** What Insert sends to the editor: the content, then the section metadata table. */
export function insertHtml(version) {
  const { content, metadata } = versionHtml(version);
  return `${content}${blockTable(metadata)}`;
}

// DA source keeps `:timer:` icon tokens as text; EDS turns them into icon spans on the server
function iconTokens(root) {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) if (/:[a-z][a-z0-9-]*:/.test(walker.currentNode.textContent)) nodes.push(walker.currentNode);
  nodes.forEach((node) => {
    const template = root.ownerDocument.createElement('template');
    template.innerHTML = escapeHtml(node.textContent)
      .replace(/:([a-z][a-z0-9-]*):/g, (_, name) => `<span class="icon icon-${name}"></span>`);
    node.replaceWith(template.content);
  });
}

/**
 * A DA document's first section as the page renders it: section metadata becomes the
 * section's classes and data attributes, and icon tokens become icons.
 * @param {string} html DA source html
 * @returns {Element|null}
 */
export function sectionFromDa(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const section = doc.querySelector('main > div');
  if (!section) return null;
  section.querySelectorAll(':scope > .section-metadata').forEach((block) => {
    [...block.children].forEach((pair) => {
      const [key, value] = pair.children;
      const name = key?.textContent.trim().toLowerCase().replace(/\s+/g, '-');
      const text = value?.textContent.trim() || '';
      if (!name) return;
      if (name === 'style') section.classList.add(...text.split(',').map((s) => s.trim().replace(/\s+/g, '-')).filter(Boolean));
      else section.dataset[name.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = text;
    });
    block.remove();
  });
  iconTokens(section);
  return section;
}

/**
 * The version built on its base exactly as the worker and the Static preview build it: the
 * version's eyebrow over the base's, and its content under the base's headline.
 * @param {string} baseSource the base fragment's DA source
 * @param {Element} version the version's section
 */
export function onBase(baseSource, version) {
  const base = sectionFromDa(baseSource);
  return base ? extendVersion(base, version) : null;
}
