import decorate, { emergencyFund, SERIES } from '../../../blocks/emergency-fund-calculator/emergency-fund-calculator.js';

jest.mock('../../../scripts/config.js', () => jest.requireActual('../../../scripts/config'));

const rows = (config) => Object.entries(config)
  .map(([key, value]) => `<div><div><p>${key}</p></div><div>${value}</div></div>`).join('');

const COPY = {
  title: '<p>Your Monthly Spending</p>',
  'housing-label': '<p>How much do you spend on housing and utilities?</p>',
  'housing-series': '<p>Housing and Utility</p>',
  'food-label': '<p>Food?</p>',
  'transport-label': '<p>Transportation?</p>',
  'essential-label': '<p>Other essentials?</p>',
  'non-essential-label': '<p>Non-essentials?</p>',
  'total-label': '<p>Total monthly expenses</p>',
  calculate: '<p>Calculate</p>',
  edit: '<p>Edit Amounts</p>',
  error: '<p>Please enter a valid amount.</p>',
  'result-template': '<p>Your Estimated 3-Month Emergency Fund Goal: {{amount}}<sup>1</sup></p>',
  'months-3': '<p>3 Months (Dual Income)</p>',
  callout: '<p><strong>Learn how to build yours</strong></p><p><a href="/guide">Read the Guide</a></p>',
  'callout-2': '<p><strong>Ready to start saving?</strong></p>',
};

function setup(lang = 'en-CA') {
  document.documentElement.lang = lang;
  document.body.innerHTML = `<main><div class="emergency-fund-calculator">${rows(COPY)}</div>
    <div class="disclaimers"><ul><li id="legal-1" data-label="1">Estimates only</li></ul></div></main>`;
  const block = document.querySelector('.emergency-fund-calculator');
  decorate(block);
  return block;
}

const fill = (block, values) => {
  Object.entries(values).forEach(([name, value]) => {
    const input = block.querySelector(`[name="${name}"]`);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const submit = (block) => block.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));

afterEach(() => {
  document.body.replaceChildren();
  document.documentElement.lang = '';
});

describe('emergencyFund', () => {
  test('the goal covers three months of the four essential categories only', () => {
    const fund = emergencyFund({
      housing: 1500, food: 600, transport: 300, essential: 200, 'non-essential': 400,
    });
    expect(fund.monthly).toBe(3000);
    expect(fund.essentials).toBe(2600);
    expect(fund.goal).toBe(7800);
    expect(fund.bars.map((b) => [b.months, b.total])).toEqual([[3, 7800], [6, 15600], [9, 23400]]);
    expect(fund.bars[1].segments.map((s) => s.name)).toEqual(SERIES);
    expect(fund.bars[1].segments[0].value).toBe(9000);
  });

  test('treats missing and unreadable amounts as zero', () => {
    expect(emergencyFund({ housing: NaN, food: 100 }).goal).toBe(300);
  });
});

describe('emergency fund calculator block', () => {
  test('places the authored copy and keeps a running monthly total of all five fields', () => {
    const block = setup();
    expect(block.querySelector('label[for="efc-housing"]').textContent).toBe('How much do you spend on housing and utilities?');
    expect(block.querySelector('button[type="submit"]').textContent).toBe('Calculate');
    fill(block, { housing: '1500', 'non-essential': '250' });
    expect(block.querySelector('.emergency-fund-calculator-total').textContent).toBe('$1,750');
  });

  test('requires the four essential fields and explains what is wrong', () => {
    const block = setup();
    fill(block, { housing: '1000', food: 'abc' });
    submit(block);
    const food = block.querySelector('[name="food"]');
    expect(food.getAttribute('aria-invalid')).toBe('true');
    expect(block.querySelector('#efc-food-error').textContent).toBe('Please enter a valid amount.');
    expect(block.querySelector('[name="transport"]').getAttribute('aria-invalid')).toBe('true');
    expect(block.querySelector('[name="non-essential"]').getAttribute('aria-invalid')).toBe('false');
    expect(document.activeElement).toBe(food);
    expect(block.querySelector('.emergency-fund-calculator-result').hidden).toBe(true);
  });

  test('shows the goal, a stacked bar per period, the callouts and a way back to the form', () => {
    const block = setup();
    fill(block, {
      housing: '1500', food: '600', transport: '300', essential: '200', 'non-essential': '400',
    });
    submit(block);
    const result = block.querySelector('.emergency-fund-calculator-result');
    expect(result.hidden).toBe(false);
    expect(block.querySelector('form').hidden).toBe(true);
    expect(result.querySelector('.emergency-fund-calculator-amount').textContent).toBe('$7,800');
    expect(result.querySelector('sup a').getAttribute('href')).toBe('#legal-1');
    const bars = [...result.querySelectorAll('.emergency-fund-calculator-chart > li')];
    expect(bars.map((li) => li.getAttribute('aria-label'))).toEqual(['3 Months (Dual Income): $7,800', '6: $15,600', '9: $23,400']);
    expect(bars[2].querySelectorAll('[data-series]')).toHaveLength(4);
    expect(result.querySelector('.emergency-fund-calculator-legend li').textContent).toBe('Housing and Utility');
    expect([...result.querySelectorAll('.emergency-fund-calculator-callout strong')].map((s) => s.textContent))
      .toEqual(['Learn how to build yours', 'Ready to start saving?']);
    result.querySelector('.emergency-fund-calculator-edit button').click();
    expect(result.hidden).toBe(true);
    expect(block.querySelector('form').hidden).toBe(false);
    expect(block.querySelector('[name="housing"]').value).toBe('1500');
  });

  test('reads French amounts and formats the result in French', () => {
    const block = setup('fr-CA');
    fill(block, {
      housing: '1 500,50', food: '0', transport: '0', essential: '0',
    });
    submit(block);
    const money = new Intl.NumberFormat('fr-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(4501.5);
    expect(block.querySelector('.emergency-fund-calculator-amount').textContent).toBe(money);
  });
});
