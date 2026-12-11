import decorate, {
  emergencyFund, ticks, digits, SERIES,
} from '../../../blocks/emergency-fund-calculator/emergency-fund-calculator.js';

jest.mock('../../../scripts/config.js', () => jest.requireActual('../../../scripts/config'));

const COPY = {
  title: 'Your Monthly Spending',
  'housing-label': 'How much do you spend on housing and utilities?',
  'housing-series': 'Housing and Utility',
  'transport-series': 'Transportation',
  'food-series': 'Food &amp; Health Essentials',
  'essential-series': 'Other essentials',
  calculate: 'Calculate',
  error: 'Please enter a valid amount.',
  total: 'Total',
  'result-template': 'Your Estimated 3-Month Emergency Fund Goal: {{amount}}',
  'months-3': '3 Months<br>(Dual Income)',
  'callout-1': '<p><strong>Ready to start saving?</strong></p><p><a href="/hisa">Learn more</a></p>',
};

// the labels come from the copy sheet; the block holds the heading and the callouts
async function setup(lang = 'en-CA') {
  document.documentElement.lang = lang;
  const { title, 'callout-1': callout, ...labels } = COPY;
  const sheet = { data: Object.entries(labels).map(([Key, Text]) => ({ Key, Text: Text.replace('<br>', '\n') })) };
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => sheet });
  document.body.innerHTML = `<main><div class="emergency-fund-calculator">
    <div><div><h3>${title}</h3><p>Fill in your expenses.</p></div></div>
    <div><div>${callout}</div></div></div></main>`;
  const block = document.querySelector('.emergency-fund-calculator');
  await decorate(block);
  block.querySelector('.emergency-fund-calculator-result').scrollIntoView = jest.fn();
  return block;
}

const fill = (block, values) => Object.entries(values).forEach(([name, value]) => {
  const input = block.querySelector(`[name="${name}"]`);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
const submit = (block) => block.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));

afterEach(() => {
  jest.restoreAllMocks();
  document.body.replaceChildren();
  document.documentElement.lang = '';
});

describe('emergencyFund', () => {
  test('the goal is three months of the four essentials; non-essentials count in the subtotal only', () => {
    const fund = emergencyFund({
      housing: 2000, food: 650, transport: 400, essential: 1234, 'non-essential': 500,
    });
    expect(fund.monthly).toBe(4784);
    expect(fund.goal).toBe(12852);
    expect(fund.bars.map((b) => b.total)).toEqual([12852, 25704, 38556]);
    expect(fund.bars[0].segments.map((s) => s.name)).toEqual(SERIES);
  });
});

describe('ticks', () => {
  test.each([
    [38556, 5000, 40000],
    [13500, 2000, 14000],
    [25020, 5000, 30000],
    [9, 1, 9],
    [0, 1, 1],
  ])('top %d steps by %d up to %d, as rbcroyalbank.com draws it', (top, tick, max) => {
    expect(ticks(top)).toEqual({ tick, max });
  });
});

describe('digits', () => {
  test.each([['12.5', '125'], ['1,234', '1234'], ['1 234,5', '12345'], ['-5', '5'], ['0012', '12'], ['abc12', '12'], ['0', '0']])(
    '%s becomes %s',
    (typed, kept) => expect(digits(typed)).toBe(kept),
  );
});

describe('emergency fund calculator block', () => {
  test('keeps a running total of all five fields', async () => {
    const block = await setup();
    fill(block, { housing: '1,500', 'non-essential': '250' });
    expect(block.querySelector('[name="housing"]').value).toBe('1500');
    expect(block.querySelector('.emergency-fund-calculator-total').textContent).toBe('$1,750');
  });

  test('flags empty essential fields and focuses the first', async () => {
    const block = await setup();
    fill(block, { housing: '1000' });
    submit(block);
    const food = block.querySelector('[name="food"]');
    expect(food.getAttribute('aria-invalid')).toBe('true');
    expect(block.querySelector('#efc-food-error').textContent).toBe('Please enter a valid amount.');
    expect(block.querySelector('[name="non-essential"]').getAttribute('aria-invalid')).toBe('false');
    expect(document.activeElement).toBe(food);
    expect(block.querySelector('.emergency-fund-calculator-result').scrollIntoView).not.toHaveBeenCalled();
  });

  test.each(['en-CA', 'fr-CA'])('focuses and positions the result after calculation in %s', async (lang) => {
    const block = await setup(lang);
    const result = block.querySelector('.emergency-fund-calculator-result');
    const focus = jest.spyOn(result, 'focus');
    fill(block, {
      housing: '2000', food: '650', transport: '400', essential: '1234',
    });
    submit(block);
    expect(document.activeElement).toBe(result);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(result.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });

    block.querySelector('.emergency-fund-calculator-edit button').click();
    expect(result.hidden).toBe(true);
    expect(document.activeElement).toBe(block.querySelector('[name="housing"]'));
  });

  test('avoids smooth scrolling when reduced motion is requested', async () => {
    const media = jest.spyOn(window, 'matchMedia').mockReturnValue({ matches: true });
    const block = await setup();
    fill(block, {
      housing: '2000', food: '650', transport: '400', essential: '1234',
    });
    submit(block);
    expect(media).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    expect(block.querySelector('.emergency-fund-calculator-result').scrollIntoView)
      .toHaveBeenCalledWith({ behavior: 'instant', block: 'start' });
  });

  test('shows the goal, two-line month labels and a screen-reader breakdown', async () => {
    const block = await setup();
    fill(block, {
      housing: '2000', food: '650', transport: '400', essential: '1234',
    });
    submit(block);
    expect(block.querySelector('form').hidden).toBe(true);
    expect(block.querySelector('.emergency-fund-calculator-amount').textContent).toBe('$12,852');
    const [first] = block.querySelectorAll('.emergency-fund-calculator-chart > li');
    expect(first.querySelector('.emergency-fund-calculator-label').innerHTML).toBe('3 Months<br>(Dual Income)');
    expect(first.querySelector('.emergency-fund-calculator-sr').textContent).toBe(
      '3 Months (Dual Income), Other essentials: $3,702, Food & Health Essentials: $1,950, Transportation: $1,200, Housing and Utility: $6,000, Total: $12,852',
    );
    expect([...block.querySelectorAll('.emergency-fund-calculator-axis li')].map((li) => li.textContent).at(-1)).toBe('$40,000');
  });

  test('French puts the dollar sign after the amount and spaces the colon', async () => {
    const block = await setup('fr-CA');
    const input = block.querySelector('[name="housing"]');
    expect(input.nextElementSibling.textContent).toBe('$');
    expect(input.placeholder).toBe('0 $');
    fill(block, {
      housing: '2000', food: '650', transport: '400', essential: '1234',
    });
    submit(block);
    expect(block.querySelector('.emergency-fund-calculator-tooltip-total').textContent).toBe('Total : 12 852 $');
  });
});

test('a key row in the block overrides the copy sheet on that page', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [{ Key: 'calculate', Text: 'Calculate' }] }) });
  document.documentElement.lang = 'en-CA';
  document.body.innerHTML = '<main><div class="emergency-fund-calculator"><div><div><h3>Title</h3></div></div><div><div>calculate</div><div>Work it out</div></div></div></main>';
  const block = document.querySelector('.emergency-fund-calculator');
  await decorate(block);
  expect(block.querySelector('[data-key="calculate"]').textContent).toBe('Work it out');
});
