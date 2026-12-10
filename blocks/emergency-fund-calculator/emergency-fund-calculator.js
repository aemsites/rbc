import { getMetadata } from '../../scripts/aem.js';
import applyConfig from '../../scripts/config.js';
import { createElement } from '../../utils/dom.js';
import { marketRoot } from '../../utils/locale.js';
import { SHEETS } from '../../utils/placeholders.js';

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

const field = ({ name }) => `
  <div class="emergency-fund-calculator-field">
    <div class="emergency-fund-calculator-question">
      <label for="efc-${name}" data-key="${name}-label"></label>
      <p id="efc-${name}-hint" data-key="${name}-hint"></p>
    </div>
    <div class="emergency-fund-calculator-input">
      <span aria-hidden="true">$</span>
      <input type="text" inputmode="numeric" autocomplete="off" id="efc-${name}" name="${name}" maxlength="9" aria-describedby="efc-${name}-hint efc-${name}-error">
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
    <p class="emergency-fund-calculator-goal"><span class="emergency-fund-calculator-check" aria-hidden="true"></span><span data-key="result-template">{{amount}}</span></p>
    <p class="emergency-fund-calculator-note" data-key="result-note"></p>
  </div>
  <div class="emergency-fund-calculator-plot">
    <ol class="emergency-fund-calculator-axis" aria-hidden="true"></ol>
    <ol class="emergency-fund-calculator-chart"></ol>
  </div>
  <ul class="emergency-fund-calculator-legend" aria-hidden="true"></ul>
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

/**
 * The y axis rbcroyalbank.com's chart draws: a step of a tenth of the top value, rounded up
 * to 1, 2 or 5 × 10ⁿ, and the first step at or above the top.
 * @param {number} top The tallest bar
 * @returns {{tick: number, max: number}} Step and axis maximum
 */
export function ticks(top) {
  if (!(top > 0)) return { tick: 1, max: 1 };
  const raw = top / 10;
  const power = 10 ** Math.floor(Math.log10(raw));
  const tick = Math.max(1, [1, 2, 5, 10].find((n) => raw / power <= n) * power);
  return { tick, max: Math.ceil(top / tick) * tick };
}

// amounts are whole dollars, as on rbcroyalbank.com: anything but digits is dropped as typed
export const digits = (value) => String(value).replace(/\D/g, '').replace(/^0+(?=\d)/, '');

const cellLines = (cell) => {
  const paragraphs = [...cell.querySelectorAll('p')];
  const parts = paragraphs.length > 1 ? paragraphs : [cell];
  return parts.flatMap((part) => part.innerHTML.split(/<br\s*\/?>/i)).map((html) => {
    const line = createElement('span');
    line.innerHTML = html;
    return line.textContent.trim();
  }).filter(Boolean);
};

// month labels keep their authored line breaks, e.g. "3 Months" / "(Dual Income)"
function readRows(block, pattern) {
  return Object.fromEntries([...block.children]
    .filter((row) => pattern.test(row.children[0]?.textContent.trim() || '') && row.children[1])
    .map((row) => [row.children[0].textContent.trim().toLowerCase(), row.children[1]]));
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
  return [...result.querySelectorAll('.emergency-fund-calculator-amount')];
}

function callout(cell) {
  cell.querySelectorAll(':scope > p').forEach((p) => {
    const a = p.querySelector('a');
    if (a && p.textContent.trim() === a.textContent.trim()) p.classList.add('link-wrapper');
  });
  return createElement('div', { class: 'emergency-fund-calculator-callout' }, [...cell.childNodes]);
}

// the calculator's labels: an authored .json link, or the market's emergency-fund-calculator sheet
async function loadCopy(block) {
  const link = [...block.querySelectorAll('a[href]')]
    .find((a) => new URL(a.href, window.location.href).pathname.endsWith('.json'));
  const path = link ? new URL(link.href, window.location.href).pathname
    : `${marketRoot()}/emergency-fund-calculator.json`;
  (link?.closest('p') || link)?.remove();
  const json = await fetch(path).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const tab = json[SHEETS[getMetadata('lang')]] || json.data || {};
  return (Array.isArray(tab) ? tab : tab.data || []).filter((row) => row.Key && row.Text);
}

/**
 * Content rows: the heading and intro, then one callout per row for the result panel. The labels
 * come from the copy sheet; a `key | value` row in the block overrides that key on this page.
 * @param {Element} block The emergency-fund-calculator block
 */
export default async function decorate(block) {
  const copy = await loadCopy(block);
  const content = [...block.children].filter((row) => row.children.length === 1);
  const intro = content.find((row) => row.querySelector('h1, h2, h3, h4, h5, h6'));
  const callouts = content.filter((row) => row !== intro && row.textContent.trim())
    .map((row) => callout(row.firstElementChild));
  content.forEach((row) => row.remove());
  const authored = new Set([...block.children]
    .map((row) => row.firstElementChild?.textContent.trim().toLowerCase()));
  copy.filter((row) => !authored.has(row.Key.trim().toLowerCase())).forEach((row) => {
    // sheet copy is authored HTML, like the account-selector sheet; line breaks become <br>
    const value = createElement('div');
    value.innerHTML = String(row.Text).replaceAll('\n', '<br>');
    block.append(createElement('div', {}, [createElement('div', {}, row.Key.trim()), value]));
  });
  const months = Object.fromEntries(Object.entries(readRows(block, /^months-\d+$/i))
    .map(([key, cell]) => [key, cellLines(cell)]));
  const config = applyConfig(block, TEMPLATE);
  const form = block.querySelector('form');
  const result = block.querySelector('.emergency-fund-calculator-result');
  const amounts = decorateResultTemplate(result.querySelector('[data-key="result-template"]'));
  block.querySelector('.emergency-fund-calculator-callouts').append(...callouts);
  const introBox = block.querySelector('.emergency-fund-calculator-intro');
  if (intro) introBox.replaceChildren(...intro.firstElementChild.childNodes);
  const locale = document.documentElement.lang || 'en-CA';
  const french = /^fr(?:-|$)/i.test(locale);
  const colon = french ? ' : ' : ': ';
  const money = (n) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(n);
  const label = (name) => config[`${name}-series`] || config[`${name}-label`] || name;
  const message = config.error || 'Please enter a valid amount.';
  const totalWord = config.total || 'Total';

  block.querySelector('.emergency-fund-calculator-legend').replaceChildren(...SERIES.map((name) => createElement('li', { 'data-series': name }, label(name))));
  FIELDS.forEach(({ name, required }) => {
    const input = form.elements[name];
    input.required = required;
    input.placeholder = money(0);
    // the dollar sign follows the amount in French, as it's written
    if (french) input.after(input.previousElementSibling);
  });

  const read = () => Object.fromEntries(FIELDS.map(({ name }) => {
    const { value } = form.elements[name];
    return [name, value ? Number(value) : NaN];
  }));
  const total = form.querySelector('.emergency-fund-calculator-total');
  const updateTotal = () => { total.textContent = money(emergencyFund(read()).monthly); };

  const validate = () => FIELDS.filter(({ name, required }) => {
    const input = form.elements[name];
    const bad = required && !input.value;
    input.setAttribute('aria-invalid', String(bad));
    form.querySelector(`#efc-${name}-error`).textContent = bad ? message : '';
    return bad;
  });

  const render = (values) => {
    const fund = emergencyFund(values);
    amounts.forEach((amount) => { amount.textContent = money(fund.goal); });
    const { tick, max } = ticks(fund.bars[fund.bars.length - 1].total);
    const plot = result.querySelector('.emergency-fund-calculator-plot');
    plot.style.setProperty('--ticks', max / tick);
    result.querySelector('.emergency-fund-calculator-axis').replaceChildren(...Array.from(
      { length: max / tick + 1 },
      (_, i) => createElement('li', {}, money(tick * i)),
    ));
    result.querySelector('.emergency-fund-calculator-chart').replaceChildren(...fund.bars.map((bar) => {
      const name = months[`months-${bar.months}`] || [String(bar.months)];
      const rows = [...bar.segments].reverse().map((s) => ({ ...s, text: `${label(s.name)}${colon}${money(s.value)}` }));
      const sum = `${totalWord}${colon}${money(bar.total)}`;
      return createElement('li', { tabindex: '0', style: `--value: ${max ? (bar.total / max) * 100 : 0}%` }, [
        createElement('div', { class: 'emergency-fund-calculator-column', 'aria-hidden': 'true' }, [
          createElement('div', { class: 'emergency-fund-calculator-bar' }, bar.segments.map((s) => createElement('span', {
            class: 'emergency-fund-calculator-segment',
            'data-series': s.name,
            style: `flex-grow: ${s.value}`,
          }))),
          createElement('span', { class: 'emergency-fund-calculator-label' }, name.flatMap((line, i) => (i ? [createElement('br'), line] : [line]))),
        ]),
        createElement('div', { class: 'emergency-fund-calculator-tooltip', 'aria-hidden': 'true' }, [
          createElement('p', { class: 'emergency-fund-calculator-tooltip-title' }, name.flatMap((line, i) => (i ? [createElement('br'), line] : [line]))),
          createElement('ul', {}, rows.map((s) => createElement('li', { 'data-series': s.name }, s.text))),
          createElement('p', { class: 'emergency-fund-calculator-tooltip-total' }, sum),
        ]),
        createElement('span', { class: 'emergency-fund-calculator-sr' }, [name.join(' '), ...rows.map((s) => s.text), sum].join(', ')),
      ]);
    }));
  };

  form.addEventListener('input', (event) => {
    const input = event.target;
    const clean = digits(input.value);
    if (clean !== input.value) input.value = clean;
    updateTotal();
    if (input.getAttribute('aria-invalid') === 'true') validate();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const invalid = validate();
    updateTotal();
    if (invalid.length) {
      form.elements[invalid[0].name].focus();
      return;
    }
    render(read());
    form.hidden = true;
    result.hidden = false;
    result.focus({ preventScroll: true });
    result.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'start',
    });
  });
  result.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && event.target.closest('.emergency-fund-calculator-chart > li')) event.target.blur();
  });
  result.querySelector('.emergency-fund-calculator-edit button').addEventListener('click', () => {
    result.hidden = true;
    form.hidden = false;
    form.elements[FIELDS[0].name].focus();
  });
  updateTotal();
}
