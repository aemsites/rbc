import { createElement } from '../../utils/dom.js';

const norm = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();
export default function decorate(block) {
  const configRows = [...block.children]
    .filter((row) => norm(row.firstElementChild?.textContent || '') === 'recommendation rules');
  const rules = configRows.length ? norm(configRows[0].children[1]?.textContent || '') : 'intersection';
  if (configRows.length > 1 || !['intersection', 'savings'].includes(rules)) {
    throw new Error('account-filter: use one Recommendation rules row with savings or intersection.');
  }
  configRows.forEach((row) => row.remove());
  const form = createElement('form', { class: 'account-filter-form' });
  const savings = rules === 'savings';

  // a row with only a label is the live count of accounts that match the choices
  const counterRow = [...block.children].find((row) => row.children.length === 1);
  const count = createElement('p', { class: 'account-filter-count-value', 'aria-live': 'polite' });
  const counter = counterRow && createElement('div', { class: 'account-filter-count' }, [
    createElement('p', {}, counterRow.textContent.trim()), count,
  ]);

  [...block.children].filter((row) => row !== counterRow).forEach((row) => {
    const [label, ...options] = [...row.children];
    const fieldset = createElement('fieldset');
    const legend = createElement('legend');
    legend.append(...label.childNodes);
    fieldset.append(legend);
    options.forEach((option) => {
      const text = option.querySelector('p')?.textContent.trim() || option.firstChild?.textContent.trim();
      const products = [...option.querySelectorAll('li')].map((li) => norm(li.textContent));
      const field = createElement('label');
      const input = createElement('input');
      input.type = 'radio';
      input.name = norm(legend.textContent);
      input.dataset.products = JSON.stringify(products);
      field.append(input, ` ${text}`);
      fieldset.append(field);
    });
    form.append(fieldset);
  });

  block.replaceChildren(...[form, counter].filter(Boolean));

  const groups = [...form.querySelectorAll('fieldset')].map((fieldset) => [...fieldset.querySelectorAll('input')]);
  const productsFor = (input) => (input ? JSON.parse(input.dataset.products) : []);
  const all = [...new Set(groups.flat().flatMap(productsFor))];
  if (savings) {
    const params = [...new URLSearchParams(window.location.search)]
      .map(([key, value]) => [key.toLowerCase(), value]);
    [['currencyof', ['canadian', 'us']], ['numberof', ['less2', 'more2']], ['balanceof', ['less5000', 'more5000']]]
      .forEach(([key, values], group) => {
        const value = params.find(([name]) => name === key)?.[1];
        const input = groups[group]?.[values.indexOf(value)];
        if (input) input.checked = true;
      });
  }
  const getComparison = () => block.closest('.section')?.querySelector('.account-comparison')
    || document.querySelector('.account-comparison');
  const update = () => {
    const selected = groups.map((group) => group.find((input) => input.checked));
    const checked = selected.filter(Boolean);
    let criteria = checked;
    const [currency, withdrawals, balance] = selected;
    if (savings) {
      // U.S. currency takes precedence; fewer than two withdrawals ignores balance in production.
      if (currency && currency === groups[0]?.[1]) criteria = [currency];
      else if (withdrawals && withdrawals === groups[1]?.[0]) {
        criteria = [currency, withdrawals].filter(Boolean);
      }
    }
    const wanted = criteria.map(productsFor);
    const matches = all.filter((name) => wanted.every((list) => list.includes(name)));
    const partialMore = savings && !currency && withdrawals && withdrawals === groups[1]?.[1]
      && balance;
    if (partialMore && balance === groups[2]?.[1]) matches.push(...productsFor(groups[0]?.[1]));
    // Production reports two matches for either balance in this partial state, but highlights
    // only Day to Day for the lower balance. Preserve that explicitly confirmed parity exception.
    count.textContent = partialMore ? 2 : matches.length;
    const table = getComparison()?.querySelector('table');
    if (!table) return false;
    const products = new Map([...table.querySelectorAll('.account-comparison-products td[data-col]')]
      .map((td) => [td.dataset.col, norm(td.querySelector('a:not(.button), h3, h4')?.textContent || td.textContent)]));
    table.querySelectorAll('thead [data-col]').forEach((header) => {
      const name = products.get(header.dataset.col);
      header.classList.toggle('account-comparison-match', checked.length > 0 && matches.includes(name));
    });
    return true;
  };
  const comparison = getComparison();
  if (!update() && comparison) {
    // The comparison table decorates asynchronously, including when URL answers are preselected.
    const observer = new MutationObserver(() => {
      if (update()) observer.disconnect();
    });
    observer.observe(comparison, { childList: true, subtree: true });
  }
  form.addEventListener('change', update);
  form.addEventListener('reset', () => { queueMicrotask(update); });
}
