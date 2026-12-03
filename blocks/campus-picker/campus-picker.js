import { createElement } from '../../utils/dom.js';

const text = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();

/**
 * Reads the authored rows: an intro row (picture | logo, heading, copy), an optional
 * `label | text` row for the dropdown prompt, then one row per campus (picture | heading,
 * branch link named for the school, details). The school's name is its branch link text.
 * @param {Element} block The campus-picker block
 * @returns {{intro: Element[]|null, label: string, campuses: Array}} The parsed content
 */
export function readCampuses(block) {
  const rows = [...block.children];
  let intro = null;
  let label = '';
  const campuses = [];
  rows.forEach((row, i) => {
    const cells = [...row.children];
    if (cells.length === 2 && text(cells[0]).toLowerCase() === 'label') {
      label = text(cells[1]);
      return;
    }
    const link = cells[cells.length - 1]?.querySelector('a[href]');
    if (i === 0 && row.querySelector('h2, h3')) {
      intro = cells;
      return;
    }
    if (!link) return;
    const picture = cells.length > 1 ? cells[0].querySelector('picture, img') : null;
    campuses.push({ name: text(link), picture, body: cells[cells.length - 1] });
  });
  return { intro, label, campuses };
}

export default function decorate(block) {
  const { intro, label, campuses } = readCampuses(block);
  if (!campuses.length) return;
  const id = `campus-picker-${document.querySelectorAll('.campus-picker select').length + 1}`;
  const select = createElement('select', { id, class: 'campus-picker-select' }, [
    createElement('option', { value: '' }, label || 'Select your school'),
    ...campuses.map((c, i) => createElement('option', { value: String(i) }, c.name)),
  ]);
  const prompt = createElement('label', { for: id, class: 'campus-picker-label' }, label || 'Select your school');
  const result = createElement('div', { class: 'campus-picker-result', 'aria-live': 'polite' });
  const cards = campuses.map((c) => {
    const card = createElement('div', { class: 'campus-picker-card' }, [
      c.picture ? createElement('div', { class: 'campus-picker-photo' }, c.picture) : null,
      createElement('div', { class: 'campus-picker-details' }, [...c.body.childNodes]),
    ]);
    card.hidden = true;
    return card;
  });
  result.append(...cards);
  select.addEventListener('change', () => {
    cards.forEach((card, i) => { card.hidden = String(i) !== select.value; });
  });

  const [art, copy] = intro || [];
  const panel = createElement('div', { class: 'campus-picker-panel' }, [
    ...(copy ? [...copy.childNodes] : []),
    createElement('div', { class: 'campus-picker-field' }, [prompt, select]),
    result,
  ]);
  const media = art && art.querySelector('picture, img')
    ? createElement('div', { class: 'campus-picker-media' }, [...art.childNodes]) : null;
  block.replaceChildren(...[media, panel].filter(Boolean));
}
