import { toCamelCase, toClassName } from '../scripts/aem.js';

function readValue(cell) {
  const links = [...cell.querySelectorAll('a[href]')];
  if (links.length) return links.map((a) => a.getAttribute('href')).join(',');
  const img = cell.querySelector('img[src]');
  if (img) return img.getAttribute('src');
  const paragraphs = [...cell.querySelectorAll('p')];
  const text = paragraphs.length
    ? paragraphs.map((p) => p.textContent.trim()).filter(Boolean).join(', ')
    : cell.textContent;
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Applies Section Metadata tables the way Edge Delivery does when it renders a page:
 * `Style` values become section classes, `Id` the section's id, every other key a `data-*`
 * attribute.
 * Rendered pages arrive without these tables; this covers markup that skipped that
 * step, such as pages served straight from local HTML.
 * @param {Element} main The container whose sections to check
 */
export default function applySectionMetadata(main) {
  main.querySelectorAll(':scope > div > div.section-metadata').forEach((meta) => {
    const section = meta.parentElement;
    [...meta.children].forEach((row) => {
      const [keyCell, valueCell] = row.children;
      const key = toClassName(keyCell?.textContent.trim() || '');
      if (!key || !valueCell) return;
      const value = readValue(valueCell);
      if (key === 'style') {
        section.classList.add(...value.split(',').map((s) => toClassName(s.trim())).filter(Boolean));
      } else if (key === 'id') {
        section.id = value;
      } else {
        section.dataset[toCamelCase(key)] = value;
      }
    });
    meta.remove();
  });
}
