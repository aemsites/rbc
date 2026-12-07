import { createOptimizedPicture, getMetadata } from '../../scripts/aem.js';
import { decorateIcons } from '../../scripts/scripts.js';
import { createElement, safeUrl } from '../../utils/dom.js';
import fetchLocalPlaceholders, { SHEETS } from '../../utils/placeholders.js';

/**
 * The schools in the language's tab of the On Campus branches sheet, in sheet order.
 * @param {string} url The sheet's JSON URL
 * @returns {Promise<object[]>} rows with Key, School, Branch, Link and Image
 */
export async function fetchSchools(url) {
  const json = await fetch(url).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const tab = json[SHEETS[getMetadata('lang')]] || json.data || json;
  return (tab.data || []).filter((row) => row.School && (row.Link || row.Key === 'other'));
}

function schoolResult(school, title) {
  const picture = school.Image ? createOptimizedPicture(school.Image, '', false, [{ width: '600' }]) : null;
  return [
    picture ? createElement('div', { class: 'campus-finder-photo' }, picture) : null,
    createElement('div', { class: 'campus-finder-branch' }, [
      createElement('h4', {}, title),
      createElement('p', {}, [
        createElement('span', { class: 'icon icon-branch' }),
        createElement('a', { href: safeUrl(school.Link), target: '_blank', rel: 'noopener' }, school.Branch || school.School),
      ]),
    ]),
  ].filter(Boolean);
}

/**
 * The block holds its intro (logo, heading) and a link to the On Campus branches sheet; the
 * schools come from the sheet, ending with an `other` row whose Branch is the fallback copy.
 * @param {Element} block The campus-finder block
 */
export default async function decorate(block) {
  const link = block.querySelector('a[href*=".json"]');
  const sheet = link?.getAttribute('href');
  (link?.closest('p') || link)?.remove();
  const [ph, rows] = await Promise.all([
    fetchLocalPlaceholders(), sheet ? fetchSchools(sheet) : [],
  ]);
  const schools = rows.filter((s) => s.Key !== 'other');
  const other = rows.find((s) => s.Key === 'other');
  const prompt = ph.campusSelectSchool || 'Select Your School';
  const heading = block.querySelector('h2, h3, h4');
  const id = `campus-finder-${document.querySelectorAll('.campus-finder select').length + 1}`;
  if (heading) heading.id ||= `${id}-label`;
  const name = heading ? { 'aria-labelledby': heading.id } : { 'aria-label': prompt };
  const select = createElement('select', { id, ...name }, [
    createElement('option', { value: '' }, prompt),
    ...schools.map((s) => createElement('option', { value: s.Key || s.School }, s.School)),
    other ? createElement('option', { value: 'other' }, other.School) : null,
  ].filter(Boolean));
  const result = createElement('div', { class: 'campus-finder-result', 'aria-live': 'polite' });
  select.addEventListener('change', () => {
    const school = schools.find((s) => (s.Key || s.School) === select.value);
    if (school) result.replaceChildren(...schoolResult(school, ph.campusBranchTitle || 'RBC On Campus'));
    else if (select.value === 'other') result.replaceChildren(createElement('p', { class: 'campus-finder-other' }, other.Branch));
    else result.replaceChildren();
    decorateIcons(result);
  });
  const intro = [...block.querySelectorAll(':scope > div > div')].flatMap((cell) => [...cell.childNodes]);
  block.replaceChildren(...intro, createElement('div', { class: 'campus-finder-field' }, select), result);
}
