import decorate, { project, axisTicks } from '../../../blocks/savings-calculator/savings-calculator.js';
import '../../../utils/footnotes.js';

jest.mock('../../../scripts/config.js', () => jest.requireActual('../../../scripts/config'));

describe('savings calculator result', () => {
  function authoredBlock(html = '{{amount}}<sup>&dagger;</sup>') {
    const block = document.createElement('div');
    block.className = 'savings-calculator';
    block.innerHTML = `<div><div>result-template</div><div><p>${html}</p></div></div>`;
    document.body.append(block);
    return block;
  }

  beforeEach(() => {
    document.body.innerHTML = '<div class="disclaimers"><details><summary>Legal disclaimers</summary><ul><li id="legal-dagger" data-label="&#8224;" tabindex="-1">Calculator disclaimer</li></ul></details></div>';
  });

  afterEach(() => {
    document.body.replaceChildren();
    document.documentElement.lang = '';
  });

  test.each(['en-CA', 'fr-CA'])('keeps one linked headline dagger after recalculation in %s', (locale) => {
    document.documentElement.lang = locale;
    const block = authoredBlock();
    decorate(block);

    const headline = block.querySelector('.savings-calculator-headline strong');
    const amount = headline.querySelector('.savings-calculator-amount');
    const link = headline.querySelector('sup a');
    const money = (value) => new Intl.NumberFormat(locale, {
      style: 'currency', currency: 'CAD', maximumFractionDigits: 0,
    }).format(value);
    expect(amount.textContent).toBe(money(14402));
    expect(link.textContent).toBe('\u2020');
    expect(link.getAttribute('href')).toBe('#legal-dagger');
    expect(link.classList.contains('footnote')).toBe(true);
    expect(link.dataset.label).toBe('\u2020');
    expect(block.querySelectorAll('sup')).toHaveLength(1);
    expect(block.querySelectorAll('.savings-calculator-totals sup')).toHaveLength(0);

    [3000, 4000, 2000].forEach((start) => {
      const input = block.querySelector('[name="start"]');
      input.value = start;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const expected = project(start, 200, 12, 5, 1).at(-1);
      expect(amount.textContent).toBe(money(expected.value));
      expect(block.querySelector('.savings-calculator-total dd').textContent).toBe(money(expected.value));
      expect(block.querySelectorAll('.savings-calculator-chart li')).toHaveLength(5);
      expect(headline.querySelectorAll('sup a')).toHaveLength(1);
      expect(headline.querySelector('sup a')).toBe(link);
    });
  });

  test('the dagger opens and focuses the existing legal disclaimer', () => {
    const block = authoredBlock();
    const row = document.getElementById('legal-dagger');
    row.scrollIntoView = jest.fn();
    decorate(block);

    block.querySelector('.savings-calculator-headline sup a').click();

    expect(row.closest('details').open).toBe(true);
    expect(row.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
    expect(document.activeElement).toBe(row);
  });

  test('preserves authored copy, formatting and repeated amount placeholders', () => {
    const block = authoredBlock('Estimate: <em>{{amount}}</em><sup>&dagger;</sup> (total {{amount}})');
    decorate(block);
    const headline = block.querySelector('[data-key="result-template"]');
    expect(headline.textContent).toBe('Estimate: $14,402\u2020 (total $14,402)');
    expect(headline.querySelector('em .savings-calculator-amount')).not.toBeNull();
    const marker = headline.querySelector('sup a');
    block.querySelector('[name="start"]').value = '3000';
    block.querySelector('form').dispatchEvent(new Event('input'));
    expect(headline.textContent).toBe('Estimate: $15,454\u2020 (total $15,454)');
    expect(headline.querySelector('sup a')).toBe(marker);
  });

  test('supports an authored result without a footnote', () => {
    const block = authoredBlock('{{amount}} saved');
    decorate(block);
    expect(block.querySelector('[data-key="result-template"]').textContent).toBe('$14,402 saved');
    expect(block.querySelector('sup')).toBeNull();
  });

  test('shows only the amount when the optional result-template row is omitted', () => {
    const block = document.createElement('div');
    decorate(block);
    expect(block.querySelector('[data-key="result-template"]').textContent).toBe('$14,402');
    expect(block.querySelector('sup')).toBeNull();
  });

  test('warns and shows the amount when an authored template omits the placeholder', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const block = authoredBlock('Missing placeholder');
    decorate(block);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('requires {{amount}}'));
    expect(block.querySelector('[data-key="result-template"]').textContent).toBe('$14,402');
    warn.mockRestore();
  });

  test.each(['en-CA', 'fr-CA'])('uses authored text for every supported label in %s', (locale) => {
    document.documentElement.lang = locale;
    const keys = [
      'title', 'intro', 'start-label', 'start-hint', 'freq-label', 'freq-hint',
      'monthly', 'weekly', 'bi-weekly', 'yearly', 'amount-label', 'amount-hint',
      'years-label', 'years-hint', 'years-1', 'years-2', 'years-3', 'years-5',
      'years-10', 'rate-label', 'rate-hint', 'save-label',
      'over-label', 'years-unit', 'deposits-label', 'interest-label', 'total-label', 'cta-label',
    ];
    const block = authoredBlock();
    block.insertAdjacentHTML('beforeend', keys.map((key) => (
      `<div><div>${key}</div><div><p>${locale} ${key}</p></div></div>`
    )).join(''));
    block.insertAdjacentHTML('beforeend', `
      <div><div>year-label</div><div>${locale} year</div></div>
      <div><div>rates-link</div><div><a href="/authored-rates">${locale} rates</a></div></div>
      <div><div>cta</div><div><a href="/authored-accounts">${locale} accounts</a></div></div>
    `);
    decorate(block);

    keys.forEach((key) => {
      expect(block.querySelector(`[data-key="${key}"]`).textContent).toBe(`${locale} ${key}`);
    });
    expect(block.querySelector('[data-key="rates-link"]').textContent).toBe(`${locale} rates`);
    expect(block.querySelector('[data-key="rates-link"]').href).toBe(new URL('/authored-rates', window.location).href);
    expect(block.querySelector('[data-key="cta"]').textContent).toBe(`${locale} accounts`);
    expect(block.querySelector('[data-key="cta"]').href).toBe(new URL('/authored-accounts', window.location).href);
    expect(block.querySelector('.savings-calculator-chart li').dataset.label).toBe(`${locale} year 1`);
    expect(block.querySelector('[name="freq"]').value).toBe('12');
    expect(block.querySelector('[name="years"]').value).toBe('5');
  });

  test('leaves omitted labels and links empty without English copy fallbacks', () => {
    const block = authoredBlock();
    decorate(block);
    block.querySelectorAll('[data-key]:not([data-key="result-template"])').forEach((element) => {
      expect(element.textContent).toBe('');
    });
    expect(block.querySelector('[data-key="rates-link"]').hasAttribute('href')).toBe(false);
    expect(block.querySelector('[data-key="cta"]').hasAttribute('href')).toBe(false);
    expect(block.querySelector('.savings-calculator-chart li').dataset.label).toBe('1');
    expect(block.querySelector('.savings-calculator-amount').textContent).toBe('$14,402');
  });
});

describe.each(['en-CA', 'fr-CA'])('savings calculator validation in %s', (locale) => {
  const maxima = [['start', 100000], ['amount', 5000], ['rate', 5]];
  const copy = {
    'start-limit-message': 'Starting deposit adjusted to 100000.',
    'amount-limit-message': 'Contribution adjusted to 5000.',
    'rate-limit-message': 'Rate adjusted to 5.',
    'years-limit-message': 'Choose 1, 2, 3, 5 or 10 years.',
    'invalid-number-message': 'Enter a valid number.',
    'nonnegative-message': 'Enter zero or a positive number.',
  };
  let block;
  let form;
  let result;
  let warn;
  const feedback = (name) => block.querySelector(`#calc-${name}-feedback`);
  const amount = () => block.querySelector('.savings-calculator-amount').textContent;
  const money = (value) => new Intl.NumberFormat(locale, {
    style: 'currency', currency: 'CAD', maximumFractionDigits: 0,
  }).format(value);
  const change = (name, value, type = 'input') => {
    form.elements[name].value = value;
    form.elements[name].dispatchEvent(new Event(type, { bubbles: true }));
  };
  const setup = (defaults = {}, withCopy = true) => {
    block = document.createElement('div');
    const config = { ...(withCopy ? copy : {}), ...defaults };
    block.innerHTML = Object.entries(config).map(([key, value]) => (
      `<div><div>${key}</div><div>${value}</div></div>`
    )).join('');
    document.body.append(block);
    decorate(block);
    form = block.querySelector('form');
    result = block.querySelector('.savings-calculator-result');
  };

  beforeEach(() => {
    document.documentElement.lang = locale;
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    document.body.replaceChildren();
    document.documentElement.lang = '';
    warn.mockRestore();
  });

  test.each(maxima)('enforces the exact %s maximum of %s without changing valid decimals', (name, max) => {
    setup();
    expect(form.elements[name].max).toBe(String(max));
    [max - 0.01, max, max + 0.01, max * 100].forEach((value) => {
      change(name, String(value));
      const expected = Math.min(value, max);
      expect(Number(form.elements[name].value.replace(',', '.'))).toBe(expected);
      expect(form.elements[name].validity.valid).toBe(true);
      expect(form.elements[name].getAttribute('aria-invalid')).toBe('false');
      expect(result.hidden).toBe(false);
      const values = {
        start: 2000, amount: 200, rate: 1, [name]: expected,
      };
      const projection = project(values.start, values.amount, 12, 5, values.rate);
      expect(amount()).toBe(money(projection.at(-1).value));
      expect(feedback(name).textContent).toBe(value > max ? copy[`${name}-limit-message`] : '');
    });
  });

  test('keeps an adjustment visible through blur and unrelated edits, then clears on correction', () => {
    setup();
    change('amount', '5001');
    const status = feedback('amount');
    expect(status.getAttribute('role')).toBe('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(form.elements.amount.getAttribute('aria-describedby')).toContain(status.id);
    form.elements.amount.dispatchEvent(new Event('focusout', { bubbles: true }));
    change('start', '3000');
    expect(status.textContent).toBe(copy['amount-limit-message']);
    change('amount', '4000');
    expect(status.textContent).toBe('');
  });

  test('requires every field to be valid before restoring results', () => {
    setup();
    change('start', '-1');
    change('amount', '-2');
    expect(result.hidden).toBe(true);
    expect(feedback('start').textContent).toBe(copy['nonnegative-message']);
    expect(form.elements.start.getAttribute('aria-invalid')).toBe('true');
    change('rate', '6');
    expect(form.elements.rate.value).toBe('5');
    expect(result.hidden).toBe(true);
    change('start', '2000');
    expect(result.hidden).toBe(true);
    change('amount', '200');
    expect(result.hidden).toBe(false);
    expect(amount()).toBe(money(project(2000, 200, 12, 5, 5).at(-1).value));
  });

  test('preserves zero, blank-as-zero and finite scientific input', () => {
    setup();
    maxima.forEach(([name]) => change(name, '0'));
    expect(amount()).toBe(money(0));
    maxima.forEach(([name]) => change(name, ''));
    expect(amount()).toBe(money(0));
    expect(result.hidden).toBe(false);
    change('start', '1e2');
    expect(form.elements.start.value).toBe('1e2');
    expect(amount()).toBe(money(100));
  });

  test('restricts years to the existing supported options and guards injected options', () => {
    setup();
    expect([...form.elements.years.options].map((o) => Number(o.value))).toEqual([1, 2, 3, 5, 10]);
    change('years', '10', 'change');
    expect(block.querySelectorAll('.savings-calculator-chart li')).toHaveLength(10);
    [15, 20].forEach((years) => {
      const option = document.createElement('option');
      option.value = years;
      form.elements.years.append(option);
      change('years', String(years));
      expect(result.hidden).toBe(true);
      expect(feedback('years').textContent).toBe(copy['years-limit-message']);
    });
    change('years', '5');
    expect(result.hidden).toBe(false);
  });

  test.each(['15', '20', '4', '0', 'oops'])('validates authored maxima and announces unsupported authored years %s', (years) => {
    setup({
      start: '100001', amount: '5001', rate: '6', years,
    });
    expect(form.elements.start.value).toBe('100000');
    expect(form.elements.amount.value).toBe('5000');
    expect(form.elements.rate.value).toBe('5');
    expect(form.elements.years.value).toBe('5');
    expect(feedback('years').textContent).toBe(copy['years-limit-message']);
    expect(amount()).toBe(money(project(100000, 5000, 12, 5, 5).at(-1).value));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('unsupported authored years'));
  });

  test.each(['NaN', 'Infinity', '1e309', 'oops'])('does not silently turn an invalid authored value %s into zero', (value) => {
    setup({ start: value });
    expect(result.hidden).toBe(true);
    expect(feedback('start').textContent).toBe(copy['invalid-number-message']);
    change('amount', '100');
    expect(result.hidden).toBe(true);
    change('start', '2000');
    expect(result.hidden).toBe(false);
  });

  test('keeps negative authored defaults invalid until corrected', () => {
    setup({ start: '-1' });
    expect(result.hidden).toBe(true);
    expect(feedback('start').textContent).toBe(copy['nonnegative-message']);
    change('amount', '5000');
    expect(result.hidden).toBe(true);
    change('start', '0');
    expect(result.hidden).toBe(false);
  });

  test('validates on submission, blur, change and Enter without navigating', () => {
    setup();
    ['change', 'focusout', 'submit'].forEach((type) => {
      form.elements.amount.value = '6000';
      const event = new Event(type, { bubbles: true, cancelable: true });
      form.elements.amount.dispatchEvent(event);
      expect(form.elements.amount.value).toBe('5000');
      if (type === 'submit') expect(event.defaultPrevented).toBe(true);
    });
    form.elements.start.value = '-1';
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    form.elements.start.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(result.hidden).toBe(true);
    expect(form.checkValidity()).toBe(false);
  });

  test('warns and uses numeric feedback if new authored messages are missing', () => {
    setup({}, false);
    change('amount', '5001');
    expect(feedback('amount').textContent).toBe('5001 \u2192 5000');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('missing authored amount-limit-message'));
    change('amount', '-1');
    expect(feedback('amount').textContent.length).toBeGreaterThan(0);
    expect(result.hidden).toBe(true);
  });

  if (locale === 'fr-CA') {
    test.each(['1,25', '1.25', '1\u00a0234,56', '1 234.56', '1\u202f234,56'])('parses the complete French value %s', (value) => {
      setup();
      change('start', value);
      const expected = value.includes('234') ? 1234.56 : 1.25;
      expect(amount()).toBe(money(project(expected, 200, 12, 5, 1).at(-1).value));
      expect(form.elements.start.type).toBe('text');
      expect(form.elements.start.inputMode).toBe('decimal');
    });

    test.each(['1,2.3', '1,2,3', '12 34,56', 'abc12', '1e', 'Infinity', '1e309', '--1'])('rejects malformed or non-finite French value %s', (value) => {
      setup();
      change('rate', value);
      expect(result.hidden).toBe(true);
      expect(feedback('rate').textContent).toBe(copy['invalid-number-message']);
      expect(form.elements.rate.validity.valid).toBe(false);
    });

    test('caps French comma decimals without rounding accepted values', () => {
      setup();
      change('rate', '4,999');
      expect(form.elements.rate.value).toBe('4,999');
      expect(amount()).toBe(money(project(2000, 200, 12, 5, 4.999).at(-1).value));
      change('rate', '5,001');
      expect(form.elements.rate.value).toBe('5');
      expect(feedback('rate').textContent).toBe(copy['rate-limit-message']);
    });
  }

  if (locale === 'en-CA') {
    test('distinguishes browser badInput from an intentionally blank field', () => {
      setup();
      const input = form.elements.rate;
      input.value = '';
      const validity = jest.spyOn(input, 'validity', 'get').mockReturnValue({ badInput: true });
      input.dispatchEvent(new Event('input', { bubbles: true }));
      expect(result.hidden).toBe(true);
      expect(feedback('rate').textContent).toBe(copy['invalid-number-message']);
      validity.mockRestore();
      change('rate', '');
      expect(result.hidden).toBe(false);
      expect(feedback('rate').textContent).toBe('');
    });
  }
});

describe('project', () => {
  test('project(1000, 0, 12, 1, 0) returns 1 result with deposits = 1000 and value = 1000', () => {
    const result = project(1000, 0, 12, 1, 0);
    expect(result).toHaveLength(1);
    expect(result[0].deposits).toBe(1000);
    expect(result[0].value).toBe(1000);
  });

  test('project(0, 100, 12, 2, 0) returns 2 results with accumulating deposits', () => {
    const result = project(0, 100, 12, 2, 0);
    expect(result).toHaveLength(2);
    // 12 monthly contributions of 100 per year
    expect(result[0].deposits).toBe(1200);
    expect(result[1].deposits).toBe(2400);
  });

  test('with rate > 0 value exceeds deposits', () => {
    const result = project(1000, 100, 12, 5, 3);
    expect(result).toHaveLength(5);
    const last = result[result.length - 1];
    expect(last.value).toBeGreaterThan(last.deposits);
  });

  test('project(0, 0, 12, 0, 0) returns empty array for 0 years', () => {
    const result = project(0, 0, 12, 0, 0);
    expect(result).toHaveLength(0);
  });
});

describe('axisTicks', () => {
  // tick must be one of 1, 2, 2.5, 5, or 10 multiplied by a power of 10
  function isValidTick(tick) {
    if (!tick) return false;
    const mag = 10 ** Math.floor(Math.log10(tick));
    const normalized = tick / mag;
    return [1, 2, 2.5, 5, 10].some((m) => Math.abs(m - normalized) < 0.0001);
  }

  test('axisTicks(1000) returns a valid tick and max >= 1000', () => {
    const { tick, max } = axisTicks(1000);
    expect(isValidTick(tick)).toBe(true);
    expect(max).toBeGreaterThanOrEqual(1000);
  });

  test('axisTicks(50000) returns a valid tick and max >= 50000', () => {
    const { tick, max } = axisTicks(50000);
    expect(isValidTick(tick)).toBe(true);
    expect(max).toBeGreaterThanOrEqual(50000);
  });

  test('axisTicks(150) returns a valid tick and max >= 150', () => {
    const { tick, max } = axisTicks(150);
    expect(isValidTick(tick)).toBe(true);
    expect(max).toBeGreaterThanOrEqual(150);
  });

  test('axisTicks(0) treats 0 as 1 and returns a valid tick', () => {
    const { tick, max } = axisTicks(0);
    expect(isValidTick(tick)).toBe(true);
    expect(max).toBeGreaterThan(0);
  });

  test('max / tick is between 5 and 8 for typical values', () => {
    [1000, 50000, 150].forEach((value) => {
      const { tick, max } = axisTicks(value);
      const gridlines = max / tick;
      expect(gridlines).toBeGreaterThanOrEqual(5);
      expect(gridlines).toBeLessThanOrEqual(8);
    });
  });
});
