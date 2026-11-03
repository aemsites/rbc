import applyConfig from '../../scripts/config.js';
import { createElement } from '../../utils/dom.js';
import linkFootnotes from '../../utils/footnotes.js';

const LIMITS = { start: 100000, amount: 5000, rate: 5 };
const YEARS = [1, 2, 3, 5, 10];
const FREQUENCIES = [1, 12, 26, 52];

const TEMPLATE = `
<form class="savings-calculator-form">
  <div class="savings-calculator-intro">
    <h3 data-key="title"></h3>
    <p data-key="intro"></p>
  </div>
  <div class="savings-calculator-field">
    <label for="calc-start" data-key="start-label"></label>
    <small data-key="start-hint"></small>
    <div class="savings-calculator-input"><span>$</span><input type="number" id="calc-start" name="start" min="0" step="any" value="2000"></div>
  </div>
  <div class="savings-calculator-field">
    <label for="calc-freq" data-key="freq-label"></label>
    <small data-key="freq-hint"></small>
    <select id="calc-freq" name="freq">
      <option value="12" data-key="monthly"></option>
      <option value="52" data-key="weekly"></option>
      <option value="26" data-key="bi-weekly"></option>
      <option value="1" data-key="yearly"></option>
    </select>
  </div>
  <div class="savings-calculator-field">
    <label for="calc-amount" data-key="amount-label"></label>
    <small data-key="amount-hint"></small>
    <div class="savings-calculator-input"><span>$</span><input type="number" id="calc-amount" name="amount" min="0" step="any" value="200"></div>
  </div>
  <div class="savings-calculator-field">
    <label for="calc-years" data-key="years-label"></label>
    <small data-key="years-hint"></small>
    <select id="calc-years" name="years">
      <option value="1" data-key="years-1"></option>
      <option value="2" data-key="years-2"></option>
      <option value="3" data-key="years-3"></option>
      <option value="5" selected data-key="years-5"></option>
      <option value="10" data-key="years-10"></option>
    </select>
  </div>
  <div class="savings-calculator-field">
    <label for="calc-rate" data-key="rate-label"></label>
    <small data-key="rate-hint"></small>
    <div class="savings-calculator-input"><input type="number" id="calc-rate" name="rate" min="0" step="any" value="1"><span>%</span></div>
  </div>
  <p><a data-key="rates-link"></a></p>
</form>
<div class="savings-calculator-result">
  <div class="savings-calculator-headline"><p data-key="save-label"></p><strong data-key="result-template">{{amount}}</strong><p class="savings-calculator-over"><span data-key="over-label"></span> <span></span> <span data-key="years-unit"></span></p></div>
  <div class="savings-calculator-plot">
    <ol class="savings-calculator-axis"></ol>
    <ol class="savings-calculator-chart"></ol>
  </div>
  <dl class="savings-calculator-totals">
    <div><dt data-key="deposits-label"></dt><dd></dd></div>
    <div><dt data-key="interest-label"></dt><dd></dd></div>
    <div class="savings-calculator-total"><dt data-key="total-label"></dt><dd></dd></div>
  </dl>
  <p class="savings-calculator-cta"><strong data-key="cta-label"></strong></p>
  <p class="button-wrapper"><a class="button primary" data-key="cta"></a></p>
</div>
`;

// rbcroyalbank.com's math: compound each contribution period, then add the deposit
export function project(start, amount, perYear, years, rate) {
  const totals = [];
  let value = start;
  let deposits = start;
  for (let year = 1; year <= years; year += 1) {
    for (let period = 0; period < perYear; period += 1) {
      value = value * (1 + rate / 100 / perYear) + amount;
      deposits += amount;
    }
    totals.push({ deposits, value });
  }
  return totals;
}

// axis: a clean tick (1, 2, 2.5 or 5 × 10^n) giving five to eight gridlines up to the top value
export function axisTicks(value) {
  const raw = (value || 1) / 6;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const tick = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((t) => t >= raw);
  return { tick, max: Math.ceil((value || 1) / tick) * tick };
}

// result-template: authored inline copy, e.g. {{amount}} followed by a superscript legal marker.
function decorateResultTemplate(result) {
  const walker = document.createTreeWalker(result, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    if (walker.currentNode.textContent.includes('{{amount}}')) nodes.push(walker.currentNode);
  }
  if (!nodes.length) {
    // eslint-disable-next-line no-console
    console.warn('savings-calculator: result-template requires {{amount}}; showing the amount only.');
    result.textContent = '{{amount}}';
    nodes.push(result.firstChild);
  }
  nodes.forEach((node) => {
    node.replaceWith(...node.textContent.split(/(\{\{amount\}\})/).map((part) => (
      part === '{{amount}}' ? createElement('span', { class: 'savings-calculator-amount' }) : part
    )));
  });
  linkFootnotes(result);
  return [...result.querySelectorAll('.savings-calculator-amount')];
}

function readNumber(value, french) {
  const text = value.trim();
  if (!text) return 0;
  if (!french) return Number(text);
  if (!/^[+-]?(?:(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(text)) return NaN;
  return Number(text.replace(/[ \u00a0\u202f]/g, '').replace(',', '.'));
}

// Rows: `key | value`; numeric keys set defaults, text/link rows supply all visible copy.
// Validation uses *-limit-message, invalid-number-message and nonnegative-message rows.
export default function decorate(block) {
  const config = applyConfig(block, TEMPLATE);
  const form = block.querySelector('form');
  const result = block.querySelector('.savings-calculator-result');
  const amounts = decorateResultTemplate(result.querySelector('[data-key="result-template"]'));
  const locale = document.documentElement.lang || 'en-CA';
  const french = /^fr(?:-|$)/i.test(locale);
  const money = (n) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(n);
  const number = (n) => new Intl.NumberFormat(locale, {
    useGrouping: false, maximumFractionDigits: 20,
  }).format(n);
  const notices = new Map();
  const feedback = new Map();
  const invalidDefaults = new Map();
  const warned = new Set();
  const message = (key, fallback) => {
    if (config[key]) return config[key];
    if (!warned.has(key)) {
      // eslint-disable-next-line no-console
      console.warn(`savings-calculator: missing authored ${key}; using numeric validation feedback.`);
      warned.add(key);
    }
    return fallback;
  };
  const names = ['start', 'amount', 'years', 'rate', 'freq'];
  names.forEach((name) => {
    const input = form.elements[name];
    if (name in LIMITS) {
      if (french) input.type = 'text';
      input.inputMode = 'decimal';
      input.max = LIMITS[name];
    } else {
      input.required = true;
    }
    const hint = input.closest('.savings-calculator-field').querySelector('small');
    hint.id = `${input.id}-hint`;
    const status = createElement('p', {
      id: `${input.id}-feedback`,
      class: 'savings-calculator-feedback',
      role: 'status',
      'aria-live': 'polite',
      'aria-atomic': 'true',
    });
    input.closest('.savings-calculator-field').append(status);
    input.setAttribute('aria-describedby', `${hint.id} ${status.id}`);
    feedback.set(name, status);
    if (config[name] === undefined) return;
    if (name === 'years' && !YEARS.includes(Number(config[name]))) {
      // eslint-disable-next-line no-console
      console.warn('savings-calculator: unsupported authored years; using 5 years.');
      notices.set(name, message('years-limit-message', `${config[name]} \u2192 5`));
      return;
    }
    input.value = config[name];
    if (name in LIMITS) {
      const value = readNumber(config[name], french);
      const unreadable = !Number.isFinite(value) || (!input.value && config[name]);
      if (unreadable || value < 0 || value > LIMITS[name]) {
        // eslint-disable-next-line no-console
        console.warn(`savings-calculator: invalid authored ${name}; applying field validation.`);
      }
      if (unreadable) invalidDefaults.set(name, config[name]);
    }
  });
  form.noValidate = true;

  const update = (event) => {
    if (event?.type === 'input') {
      notices.delete(event.target.name);
      invalidDefaults.delete(event.target.name);
    }
    const values = {};
    let valid = true;
    names.forEach((name) => {
      const input = form.elements[name];
      input.setCustomValidity('');
      let value = invalidDefaults.has(name) || input.validity.badInput
        ? NaN : readNumber(input.value, french);
      let error = '';
      if (name in LIMITS) {
        const range = `0 \u2264 ${input.labels[0]?.textContent || name} \u2264 ${number(LIMITS[name])}`;
        if (!Number.isFinite(value)) {
          error = message('invalid-number-message', input.validationMessage || range);
        } else if (value < 0) {
          error = message('nonnegative-message', input.validationMessage || range);
        } else if (value > LIMITS[name]) {
          const previous = input.value;
          value = LIMITS[name];
          input.value = french ? number(value) : String(value);
          notices.set(name, message(`${name}-limit-message`, `${previous} \u2192 ${number(value)}`));
        }
      } else {
        const supported = name === 'years' ? YEARS : FREQUENCIES;
        if (!supported.includes(value)) {
          error = message(name === 'years' ? 'years-limit-message' : 'invalid-number-message', supported.join(', '));
        }
      }
      input.setCustomValidity(error);
      input.setAttribute('aria-invalid', String(Boolean(error)));
      const status = feedback.get(name);
      const text = error || notices.get(name) || '';
      if (status.textContent !== text) status.textContent = text;
      status.classList.toggle('is-error', Boolean(error));
      if (error) valid = false;
      values[name] = value;
    });
    result.hidden = !valid;
    if (!valid) return;
    const totals = project(values.start, values.amount, values.freq, values.years, values.rate);
    const last = totals[totals.length - 1] || { deposits: 0, value: 0 };
    amounts.forEach((amount) => { amount.textContent = money(last.value); });
    result.querySelector('.savings-calculator-over span:nth-child(2)').textContent = values.years;
    const [dep, int, tot] = result.querySelectorAll('dd');
    dep.textContent = money(last.deposits);
    int.textContent = money(last.value - last.deposits);
    tot.textContent = money(last.value);
    const { tick, max } = axisTicks(last.value);
    const axis = result.querySelector('.savings-calculator-axis');
    axis.parentElement.style.setProperty('--ticks', max / tick);
    axis.replaceChildren(...Array.from({ length: max / tick + 1 }, (_, i) => {
      const li = document.createElement('li');
      li.textContent = money(tick * i);
      return li;
    }));
    const chart = result.querySelector('.savings-calculator-chart');
    chart.replaceChildren(...totals.map(({ deposits, value }, i) => {
      const li = document.createElement('li');
      li.style.setProperty('--deposits', `${(deposits / value) * 100}%`);
      li.style.setProperty('--value', `${(value / max) * 100}%`);
      li.dataset.label = [config['year-label'], i + 1].filter(Boolean).join(' ');
      li.title = money(value);
      return li;
    }));
  };
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('focusout', update);
  const submit = (event) => {
    event.preventDefault();
    update();
    form.reportValidity();
  };
  form.addEventListener('submit', submit);
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target.tagName === 'INPUT') submit(event);
  });
  update();
}
