import { createElement } from '../../utils/dom.js';

const norm = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();

export default function decorate(block) {
  const form = document.createElement('form');
  form.className = 'account-filter-form';

  // a row with only a label is the live count of accounts that match the choices
  const counterRow = [...block.children].find((row) => row.children.length === 1);
  const count = createElement('p', { class: 'account-filter-count-value', 'aria-live': 'polite' });
  const counter = counterRow && createElement('div', { class: 'account-filter-count' }, [
    createElement('p', {}, counterRow.textContent.trim()), count,
  ]);

  [...block.children].filter((row) => row !== counterRow).forEach((row) => {
    const [label, ...options] = [...row.children];
    const fieldset = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.append(...label.childNodes);
    fieldset.append(legend);
    options.forEach((option) => {
      const text = option.querySelector('p')?.textContent.trim() || option.firstChild?.textContent.trim();
      const products = [...option.querySelectorAll('li')].map((li) => norm(li.textContent));
      const field = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = norm(legend.textContent);
      input.dataset.products = JSON.stringify(products);
      field.append(input, ` ${text}`);
      fieldset.append(field);
    });
    form.append(fieldset);
  });

  block.replaceChildren(...[form, counter].filter(Boolean));

  // the comparison block builds its table after this one decorates, so resolve it on each change
  const all = [...new Set([...form.querySelectorAll('input')].flatMap((input) => JSON.parse(input.dataset.products)))];
  const countMatches = () => {
    const wanted = [...form.querySelectorAll('input:checked')].map((input) => JSON.parse(input.dataset.products));
    count.textContent = all.filter((name) => wanted.every((list) => list.includes(name))).length;
  };
  countMatches();
  form.addEventListener('change', countMatches);
  const update = () => {
    const table = block.closest('.section')?.querySelector('.account-comparison table')
      || document.querySelector('.account-comparison table');
    if (!table) return;
    const products = new Map([...table.querySelectorAll('.account-comparison-products td[data-col]')]
      .map((td) => [td.dataset.col, norm(td.querySelector('a:not(.button), h3, h4')?.textContent || td.textContent)]));
    const checked = [...form.querySelectorAll('input:checked')];
    const wanted = checked.map((input) => JSON.parse(input.dataset.products));
    table.querySelectorAll('thead [data-col]').forEach((header) => {
      const name = products.get(header.dataset.col);
      header.classList.toggle('account-comparison-match', checked.length > 0 && wanted.every((list) => list.includes(name)));
    });
  };
  form.addEventListener('change', update);
}
