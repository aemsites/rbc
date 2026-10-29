import applyConfig from '../../scripts/config.js';
import { createElement } from '../../utils/dom.js';
import linkFootnotes from '../../utils/footnotes.js';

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
      <option value="15" data-key="years-15"></option>
      <option value="20" data-key="years-20"></option>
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

// Rows: `key | value`; numeric keys set defaults, text/link rows supply all visible copy.
export default function decorate(block) {
  const config = applyConfig(block, TEMPLATE);
  const form = block.querySelector('form');
  const result = block.querySelector('.savings-calculator-result');
  const amounts = decorateResultTemplate(result.querySelector('[data-key="result-template"]'));
  const locale = document.documentElement.lang || 'en-CA';
  const money = (n) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(n);
  ['start', 'amount', 'years', 'rate', 'freq'].forEach((name) => {
    if (config[name]) form.elements[name].value = config[name];
  });

  const update = () => {
    const get = (name) => parseFloat(form.elements[name].value) || 0;
    const totals = project(get('start'), get('amount'), get('freq'), get('years'), get('rate'));
    const last = totals[totals.length - 1] || { deposits: 0, value: 0 };
    amounts.forEach((amount) => { amount.textContent = money(last.value); });
    result.querySelector('.savings-calculator-over span:nth-child(2)').textContent = get('years');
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
  form.addEventListener('submit', (e) => e.preventDefault());
  update();
}
