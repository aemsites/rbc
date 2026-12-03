import applyConfig from '../../scripts/config.js';
import { createElement } from '../../utils/dom.js';
import linkFootnotes from '../../utils/footnotes.js';
import { axisTicks, readNumber } from '../../utils/calculator.js';

// form order; `required` matches rbcroyalbank.com, where non-essentials are optional
const FIELDS = [
  { name: 'housing', required: true },
  { name: 'food', required: true },
  { name: 'transport', required: true },
  { name: 'essential', required: true },
  { name: 'non-essential', required: false },
];
// chart stack, bottom to top; non-essentials are left out of the goal
export const SERIES = ['housing', 'transport', 'food', 'essential'];
export const MONTHS = [3, 6, 9];
const MAX_LENGTH = 9;

const field = ({ name }) => `
  <div class="emergency-fund-calculator-field">
    <div class="emergency-fund-calculator-question">
      <label for="efc-${name}" data-key="${name}-label"></label>
      <p id="efc-${name}-hint" data-key="${name}-hint"></p>
    </div>
    <div class="emergency-fund-calculator-input">
      <span aria-hidden="true">$</span>
      <input type="text" inputmode="decimal" autocomplete="off" id="efc-${name}" name="${name}" placeholder="0" maxlength="${MAX_LENGTH}" aria-describedby="efc-${name}-hint efc-${name}-error">
    </div>
    <p class="emergency-fund-calculator-error" id="efc-${name}-error"></p>
  </div>`;

const TEMPLATE = `
<form class="emergency-fund-calculator-form" novalidate>
  <div class="emergency-fund-calculator-intro">
    <h3 data-key="title"></h3>
    <p data-key="intro"></p>
  </div>
  ${FIELDS.map(field).join('')}
  <div class="emergency-fund-calculator-subtotal">
    <p class="emergency-fund-calculator-total-label" data-key="total-label"></p>
    <p class="emergency-fund-calculator-total" aria-live="polite"></p>
  </div>
  <p class="button-wrapper"><button type="submit" class="button primary" data-key="calculate"></button></p>
</form>
<div class="emergency-fund-calculator-result" tabindex="-1" hidden>
  <p class="emergency-fund-calculator-edit"><button type="button" data-key="edit"></button></p>
  <div class="emergency-fund-calculator-headline">
    <strong data-key="result-template">{{amount}}</strong>
    <p data-key="result-note"></p>
  </div>
  <div class="emergency-fund-calculator-plot">
    <ol class="emergency-fund-calculator-axis" aria-hidden="true"></ol>
    <ol class="emergency-fund-calculator-chart"></ol>
  </div>
  <ul class="emergency-fund-calculator-legend"></ul>
  <div class="emergency-fund-calculator-callouts"></div>
</div>
`;

/**
 * Works out the emergency fund for typed monthly expenses.
 * @param {Object<string, number>} expenses Monthly amount per field name
 * @returns {{monthly: number, essentials: number, goal: number, bars: Array}} The fund figures
 */
export function emergencyFund(expenses) {
  const amount = (name) => (Number.isFinite(expenses[name]) ? expenses[name] : 0);
  const monthly = FIELDS.reduce((sum, { name }) => sum + amount(name), 0);
  const essentials = SERIES.reduce((sum, name) => sum + amount(name), 0);
  const bars = MONTHS.map((months) => ({
    months,
    total: essentials * months,
    segments: SERIES.map((name) => ({ name, value: amount(name) * months })),
  }));
  return {
    monthly, essentials, goal: essentials * MONTHS[0], bars,
  };
}

function decorateResultTemplate(result) {
  const walker = document.createTreeWalker(result, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    if (walker.currentNode.textContent.includes('{{amount}}')) nodes.push(walker.currentNode);
  }
  if (!nodes.length) {
    result.append(' ', '{{amount}}');
    nodes.push(result.lastChild);
  }
  nodes.forEach((node) => {
    node.replaceWith(...node.textContent.split(/(\{\{amount\}\})/).map((part) => (
      part === '{{amount}}' ? createElement('span', { class: 'emergency-fund-calculator-amount' }) : part
    )));
  });
  linkFootnotes(result);
  return [...result.querySelectorAll('.emergency-fund-calculator-amount')];
}

function readCallouts(block) {
  return [...block.children]
    .filter((row) => /^callout/i.test(row.children[0]?.textContent.trim() || '') && row.children[1])
    .map((row) => createElement('div', { class: 'emergency-fund-calculator-callout' }, [...row.children[1].childNodes]));
}

// Rows: `key | value`. Text rows supply all visible copy; `callout` rows fill the result panel.
export default function decorate(block) {
  const callouts = readCallouts(block);
  const config = applyConfig(block, TEMPLATE);
  const form = block.querySelector('form');
  const result = block.querySelector('.emergency-fund-calculator-result');
  const amounts = decorateResultTemplate(result.querySelector('[data-key="result-template"]'));
  block.querySelector('.emergency-fund-calculator-callouts').append(...callouts);
  const locale = document.documentElement.lang || 'en-CA';
  const french = /^fr(?:-|$)/i.test(locale);
  const money = (n) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(n);
  const label = (name) => config[`${name}-series`] || config[`${name}-label`] || name;
  const message = config.error || 'Please enter a valid amount.';

  block.querySelector('.emergency-fund-calculator-legend').replaceChildren(...SERIES.map((name) => createElement('li', { 'data-series': name }, label(name))));
  FIELDS.forEach(({ name, required }) => {
    form.elements[name].required = required;
  });

  const read = () => Object.fromEntries(FIELDS.map(({ name }) => [
    name, readNumber(form.elements[name].value, french),
  ]));
  const total = form.querySelector('.emergency-fund-calculator-total');
  const updateTotal = () => { total.textContent = money(emergencyFund(read()).monthly); };

  const validate = () => {
    const values = read();
    const invalid = FIELDS.filter(({ name, required }) => {
      const input = form.elements[name];
      const value = values[name];
      const bad = !Number.isFinite(value) || value < 0 || (required && !input.value.trim());
      input.setAttribute('aria-invalid', String(bad));
      form.querySelector(`#efc-${name}-error`).textContent = bad ? message : '';
      return bad;
    });
    return { values, invalid };
  };

  const render = (values) => {
    const fund = emergencyFund(values);
    amounts.forEach((amount) => { amount.textContent = money(fund.goal); });
    const { tick, max } = axisTicks(fund.bars[fund.bars.length - 1].total);
    const plot = result.querySelector('.emergency-fund-calculator-plot');
    plot.style.setProperty('--ticks', max / tick);
    result.querySelector('.emergency-fund-calculator-axis').replaceChildren(...Array.from(
      { length: max / tick + 1 },
      (_, i) => createElement('li', {}, money(tick * i)),
    ));
    result.querySelector('.emergency-fund-calculator-chart').replaceChildren(...fund.bars.map((bar) => {
      const name = config[`months-${bar.months}`] || String(bar.months);
      const breakdown = bar.segments.map((s) => `${label(s.name)}: ${money(s.value)}`);
      const li = createElement('li', {
        'aria-label': `${name}: ${money(bar.total)}`,
        title: [name, ...breakdown, money(bar.total)].join('\n'),
      }, [
        createElement('div', { class: 'emergency-fund-calculator-bar', style: `--value: ${max ? (bar.total / max) * 100 : 0}%` }, bar.segments.map((s) => createElement('span', {
          'data-series': s.name,
          style: `flex-grow: ${s.value}`,
        }))),
        createElement('span', { class: 'emergency-fund-calculator-label' }, name),
      ]);
      return li;
    }));
  };

  form.addEventListener('input', (event) => {
    updateTotal();
    if (event.target.getAttribute('aria-invalid') === 'true') validate();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const { values, invalid } = validate();
    updateTotal();
    if (invalid.length) {
      form.elements[invalid[0].name].focus();
      return;
    }
    render(values);
    form.hidden = true;
    result.hidden = false;
    result.focus();
  });
  result.querySelector('.emergency-fund-calculator-edit button').addEventListener('click', () => {
    result.hidden = true;
    form.hidden = false;
    form.elements[FIELDS[0].name].focus();
  });
  updateTotal();
}
