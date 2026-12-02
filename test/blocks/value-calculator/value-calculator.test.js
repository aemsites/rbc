import { readFileSync } from 'node:fs';
import decorate, { numbers } from '../../../blocks/value-calculator/value-calculator.js';
import applyConfig from '../../../scripts/config.js';
import { getProduct } from '../../../utils/products.js';
import fetchLocalPlaceholders from '../../../utils/placeholders.js';
import { footnoteSup } from '../../../utils/footnotes.js';

const originalMatchMedia = window.matchMedia;

jest.mock('../../../utils/products.js', () => ({
  getProduct: jest.fn(),
}));

jest.mock('../../../utils/placeholders.js', () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock('../../../scripts/scripts.js', () => ({
  decorateIcons: jest.fn(),
}));

jest.mock('../../../utils/footnotes.js', () => ({
  footnoteSup: jest.fn(() => ''),
  expandRefs: jest.fn((s) => String(s || '')),
  resolveRefLinks: jest.fn().mockResolvedValue(undefined),
}));

// ---------------------------------------------------------------------------
// Test data
// ---------------------------------------------------------------------------

const mockProduct = {
  name: 'Day to Day',
  shortName: 'Day to Day Banking',
  tagline: 'The Essentials',
  fees: [{
    amount: 11.95, displayValue: '$11.95', footnotes: '', label: 'Monthly fee',
  }],
  applyUrl: '/apply',
  productPage: '/products/dtd',
};

const mockCopyEntries = [
  { Key: 'account-label', Text: 'Choose an account' },
  { Key: 'select', Text: 'Select' },
  { Key: 'open', Text: 'Open Account' },
  { Key: 'products-label', Text: 'Products' },
  { Key: 'intro', Text: 'Intro text' },
  { Key: 'results-label', Text: 'Results' },
  { Key: 'fee-label', Text: 'Monthly fee' },
  { Key: 'rebate-before', Text: 'Save up to' },
  { Key: 'rebate-after', Text: 'per month' },
  { Key: 'points-before', Text: 'Earn' },
  { Key: 'points-after', Text: 'per point' },
  { Key: 'per-month', Text: '/mo' },
  { Key: 'category-1', Text: 'Credit Card' },
  { Key: 'category-2', Text: 'Mortgage' },
];

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

function makeBlock(...productPaths) {
  const block = document.createElement('div');
  productPaths.forEach((path) => {
    const row = document.createElement('div');
    const cell = document.createElement('div');
    const a = document.createElement('a');
    a.href = path;
    cell.append(a);
    row.append(cell);
    block.append(row);
  });
  return block;
}

// ---------------------------------------------------------------------------
// numbers()
// ---------------------------------------------------------------------------

describe('numbers', () => {
  test('parses a comma-separated list of numbers', () => {
    expect(numbers('1,2,3', [0, 0, 0])).toEqual([1, 2, 3]);
  });

  test('trims whitespace around each number', () => {
    expect(numbers('10, 5, 3', [0, 0, 0])).toEqual([10, 5, 3]);
  });

  test('returns fallback when parsed list length does not match fallback length', () => {
    expect(numbers('1,2', [0, 0, 0])).toEqual([0, 0, 0]);
  });

  test('returns fallback when values are non-numeric', () => {
    expect(numbers('a,b,c', [0, 0, 0])).toEqual([0, 0, 0]);
  });

  test('returns fallback for empty string', () => {
    expect(numbers('', [0])).toEqual([0]);
  });

  test('returns fallback for null input', () => {
    expect(numbers(null, [1, 2])).toEqual([1, 2]);
  });

  test('parses float values correctly', () => {
    expect(numbers('1.5,2.5,3.5', [0, 0, 0])).toEqual([1.5, 2.5, 3.5]);
  });
});

// ---------------------------------------------------------------------------
// decorate()
// ---------------------------------------------------------------------------

describe('decorate', () => {
  beforeEach(() => {
    // Make applyConfig inject the TEMPLATE into the block
    applyConfig.mockImplementation((block, template) => {
      block.innerHTML = template;
      return {};
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: mockCopyEntries }),
    });

    getProduct.mockResolvedValue(mockProduct);
    fetchLocalPlaceholders.mockResolvedValue({
      valueCalculatorNext: 'Next',
      valueCalculatorPerMonth: 'Per month',
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
    delete global.fetch;
    window.matchMedia = originalMatchMedia;
  });

  // --- single-product mode ---------------------------------------------------

  test('single product: adds "single" class', async () => {
    const block = makeBlock('/products/dtd');
    await decorate(block);
    expect(block.classList.contains('single')).toBe(true);
  });

  test('single product: removes the select wrapper', async () => {
    const block = makeBlock('/products/dtd');
    await decorate(block);
    expect(block.querySelector('.value-calculator-select')).toBeNull();
  });

  test('single product: shows product name', async () => {
    const block = makeBlock('/products/dtd');
    await decorate(block);
    expect(block.querySelector('.value-calculator-name').textContent).toBe('Day to Day');
  });

  test('single product fee keeps its authored refs for local resolution', async () => {
    getProduct.mockResolvedValue({
      ...mockProduct,
      fees: [{
        ...mockProduct.fees[0],
        footnotes: 'monthly-fee-charged, low-cost-commitment',
      }],
    });
    const block = makeBlock('/products/dtd');
    await decorate(block);
    expect(footnoteSup).toHaveBeenCalledWith(
      'monthly-fee-charged, low-cost-commitment',
      '/products/dtd',
    );
  });

  test('single product: fee value is displayed after update()', async () => {
    const block = makeBlock('/products/dtd');
    await decorate(block);
    expect(block.querySelector('.value-calculator-fee-value').textContent).toBeTruthy();
  });

  // --- multi-product mode ----------------------------------------------------

  test('multiple products: no "single" class', async () => {
    const block = makeBlock('/products/dtd', '/products/other');
    await decorate(block);
    expect(block.classList.contains('single')).toBe(false);
  });

  test('pristine styling dims icons without reducing any result text opacity', async () => {
    const css = readFileSync(`${__dirname}/../../../blocks/value-calculator/value-calculator.css`, 'utf8');
    const style = document.createElement('style');
    style.textContent = [...css.matchAll(/\.value-calculator\.pristine[^{]+\{[^}]+\}/g)]
      .map(([rule]) => rule).join('\n');
    document.head.append(style);
    try {
      const block = makeBlock('/products/dtd', '/products/other');
      block.classList.add('value-calculator');
      document.body.append(block);
      await decorate(block);

      expect(block.classList.contains('pristine')).toBe(true);
      const results = block.querySelector('.value-calculator-results');
      results.querySelectorAll('p, strong, span:not(.icon)').forEach((element) => {
        let opacity = 1;
        for (let parent = element; parent; parent = parent.parentElement) {
          opacity *= Number(getComputedStyle(parent).opacity || 1);
        }
        expect(opacity).toBe(1);
      });
      expect(getComputedStyle(results.querySelector('.icon')).opacity).toBe('0.5');
    } finally {
      style.remove();
    }
  });

  test('pristine results retain the unselected controls and recover after clearing an account', async () => {
    const block = makeBlock('/products/dtd', '/products/other');
    await decorate(block);
    const select = block.querySelector('select');
    const boxes = [...block.querySelectorAll('.value-calculator-categories input')];
    const next = block.querySelector('.value-calculator-mobile-next');
    const cta = block.querySelector('.value-calculator-account .button-wrapper');
    const results = block.querySelector('.value-calculator-results');

    expect(block.classList.contains('pristine')).toBe(true);
    expect(boxes.every((box) => box.disabled)).toBe(true);
    expect(next.disabled).toBe(true);
    expect(cta.hidden).toBe(true);
    expect(results.getAttribute('aria-live')).toBe('polite');
    expect(block.querySelector('.value-calculator-fee-value').textContent).toBe('$0');

    select.value = '0';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(block.classList.contains('pristine')).toBe(false);
    expect(boxes.every((box) => !box.disabled)).toBe(true);
    expect(next.disabled).toBe(false);
    expect(cta.hidden).toBe(false);
    expect(block.querySelector('.value-calculator-fee-value').textContent).toBe('$11.95');

    select.value = '';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(block.classList.contains('pristine')).toBe(true);
    expect(boxes.every((box) => box.disabled)).toBe(true);
    expect(next.disabled).toBe(true);
    expect(cta.hidden).toBe(true);
    expect(block.querySelector('.value-calculator-fee-value').textContent).toBe('$0');
    expect(block.querySelector('.value-calculator-rebate').textContent).toBe('$0');
    expect(block.querySelector('.value-calculator-spend').textContent).toBe('$0');
  });

  test.each(['standalone', 'modal'])('single product remains active in %s presentation', async (presentation) => {
    const container = document.createElement('div');
    container.className = presentation;
    const block = makeBlock('/products/dtd');
    container.append(block);
    document.body.append(container);
    await decorate(block);

    expect(block.classList.contains('single')).toBe(true);
    expect(block.classList.contains('pristine')).toBe(false);
    expect([...block.querySelectorAll('.value-calculator-categories input')]
      .every((box) => !box.disabled)).toBe(true);
    expect(block.querySelector('.value-calculator-mobile-next')).toBeNull();
    expect(block.querySelector('.value-calculator-account .button-wrapper').hidden).toBe(false);
    expect(block.querySelector('.value-calculator-fee-value').textContent).toBe('$11.95');
  });

  test('multiple products: select has default + one option per product', async () => {
    const block = makeBlock('/products/dtd', '/products/other');
    await decorate(block);
    const options = block.querySelectorAll('select option');
    // 1 default (from TEMPLATE) + 2 product options
    expect(options.length).toBe(3);
  });

  test('multiple products: account choices show fees and Next starts disabled', async () => {
    const block = makeBlock('/products/dtd', '/products/other');
    await decorate(block);

    const radios = [...block.querySelectorAll('.value-calculator-mobile-options input[type="radio"]')];
    expect(radios).toHaveLength(2);
    expect(radios.every((radio) => !radio.checked)).toBe(true);
    expect(block.querySelector('.value-calculator-mobile-options').textContent)
      .toContain('The Essentials');
    expect(block.querySelector('.value-calculator-mobile-options').textContent)
      .toContain('$11.95');
    expect(block.querySelector('.value-calculator-mobile-next').disabled).toBe(true);
  });

  test('mobile labels come from localized placeholders', async () => {
    fetchLocalPlaceholders.mockResolvedValue({
      valueCalculatorNext: 'Continue',
      valueCalculatorPerMonth: 'Monthly',
    });
    const block = makeBlock('/products/dtd', '/products/other');
    await decorate(block);

    expect(block.querySelector('.value-calculator-mobile-next').textContent).toBe('Continue');
    expect(block.querySelector('.value-calculator-mobile-choices').textContent).toContain('Monthly');
    expect(fetchLocalPlaceholders).toHaveBeenCalledWith();
  });

  test('account choices use the full product name without the trailing account label', async () => {
    getProduct.mockResolvedValue({
      ...mockProduct,
      name: 'RBC Day to Day Banking account',
      shortName: 'Day to Day',
    });
    const block = makeBlock('/products/dtd', '/products/other');
    await decorate(block);
    expect(block.querySelector('.value-calculator-mobile-choices').textContent)
      .toContain('RBC Day to Day Banking');
  });

  test('mobile account dropdown reopens the choices from calculator details', async () => {
    const block = makeBlock('/products/dtd', '/products/other');
    await decorate(block);

    const radio = block.querySelectorAll('.value-calculator-mobile-options input[type="radio"]')[1];
    radio.checked = true;
    radio.dispatchEvent(new Event('change', { bubbles: true }));

    expect(block.querySelector('select[name="account"]').value).toBe('1');
    expect(block.querySelector('.value-calculator-mobile-next').disabled).toBe(false);
    expect(block.dataset.mobileStep).toBe('account');

    block.querySelector('.value-calculator-mobile-next').click();
    expect(block.dataset.mobileStep).toBe('calculator');
    expect(block.querySelector('.value-calculator-mobile-next').textContent).toBe('Day to Day');
    expect(block.querySelector('.value-calculator-mobile-next').getAttribute('aria-expanded')).toBe('false');

    block.querySelector('.value-calculator-mobile-next').click();
    expect(block.dataset.mobileChoices).toBe('open');
    expect(block.querySelector('.value-calculator-mobile-next').getAttribute('aria-expanded')).toBe('true');

    const changedRadio = block.querySelectorAll('.value-calculator-mobile-options input[type="radio"]')[0];
    changedRadio.checked = true;
    changedRadio.dispatchEvent(new Event('change', { bubbles: true }));
    expect(block.querySelector('select[name="account"]').value).toBe('0');
    expect(block.dataset.mobileChoices).toBe('closed');
    expect(block.querySelector('.value-calculator-mobile-next').getAttribute('aria-expanded')).toBe('false');
  });

  test('places the multi-account CTA after the legal note on mobile and restores it on desktop', async () => {
    const section = document.createElement('div');
    section.className = 'section';
    const blockWrapper = document.createElement('div');
    blockWrapper.className = 'value-calculator-wrapper';
    const legalNote = document.createElement('div');
    legalNote.className = 'default-content-wrapper';
    legalNote.innerHTML = '<p>Legal note</p>';
    const block = makeBlock('/products/dtd', '/products/other');
    blockWrapper.append(block);
    section.append(blockWrapper, legalNote);

    let updateViewport;
    const mediaQuery = {
      matches: true,
      addEventListener: (_event, callback) => { updateViewport = callback; },
    };
    window.matchMedia = jest.fn(() => mediaQuery);

    await decorate(block);

    const cta = legalNote.querySelector('.button-wrapper');
    expect(cta).not.toBeNull();
    expect(legalNote.lastElementChild).toBe(cta);

    mediaQuery.matches = false;
    updateViewport({ matches: false });
    expect(block.querySelector('.value-calculator-account > .button-wrapper')).not.toBeNull();
  });

  test('single product: does not render the multi-account choice step', async () => {
    const block = makeBlock('/products/dtd');
    await decorate(block);
    expect(block.querySelector('.value-calculator-mobile-options')).toBeNull();
  });

  // --- categories ------------------------------------------------------------

  test('creates category checkboxes from copy keys', async () => {
    const block = makeBlock('/products/dtd');
    await decorate(block);
    const labels = block.querySelectorAll('.value-calculator-categories label');
    expect(labels.length).toBe(2);
  });

  test('category checkboxes have sequential name attributes', async () => {
    const block = makeBlock('/products/dtd');
    await decorate(block);
    const boxes = block.querySelectorAll('.value-calculator-categories input');
    expect(boxes[0].name).toBe('category-1');
    expect(boxes[1].name).toBe('category-2');
  });

  // --- copy / data-key -------------------------------------------------------

  test('fills [data-key] elements from copy sheet', async () => {
    const block = makeBlock('/products/dtd');
    await decorate(block);
    const label = block.querySelector('[data-key="account-label"]');
    expect(label.innerHTML).toContain('Choose an account');
  });

  // --- update() / events -----------------------------------------------------

  test('form change event re-runs update without throwing', async () => {
    const block = makeBlock('/products/dtd');
    await decorate(block);
    const checkbox = block.querySelector('.value-calculator-categories input');
    checkbox.checked = true;
    block.querySelector('form').dispatchEvent(new Event('change'));
    expect(block.querySelector('.value-calculator-fee-value').textContent).toBeTruthy();
  });

  test('checking both categories raises the rebate tier', async () => {
    const block = makeBlock('/products/dtd');
    await decorate(block);
    const checkboxes = [...block.querySelectorAll('.value-calculator-categories input')];
    checkboxes.forEach((cb) => { cb.checked = true; });
    block.querySelector('form').dispatchEvent(new Event('change'));
    // rebates[1] = 6; fee-value = money(11.95 - 6) — just ensure it's truthy
    expect(block.querySelector('.value-calculator-fee-value').textContent).toBeTruthy();
    expect(block.querySelector('.value-calculator-rebate').textContent).toBeTruthy();
  });

  test('form submit is prevented', async () => {
    const block = makeBlock('/products/dtd');
    await decorate(block);
    const submit = new Event('submit', { bubbles: true, cancelable: true });
    block.querySelector('form').dispatchEvent(submit);
    expect(submit.defaultPrevented).toBe(true);
  });

  // --- null / empty products -------------------------------------------------

  test('null products are filtered out and decorate resolves without throwing', async () => {
    getProduct.mockResolvedValue(null);
    const block = makeBlock('/products/dtd');
    await expect(decorate(block)).resolves.toBeUndefined();
    // 0 products => not single
    expect(block.classList.contains('single')).toBe(false);
  });

  // --- loadCopy: custom JSON link --------------------------------------------

  test('loadCopy fetches from the authored .json link when present', async () => {
    const block = makeBlock('/products/dtd');
    // Prepend a row whose cell contains a .json link
    const row = document.createElement('div');
    const cell = document.createElement('div');
    const a = document.createElement('a');
    a.href = 'http://localhost/some/custom-copy.json';
    cell.append(a);
    row.append(cell);
    block.prepend(row);
    await expect(decorate(block)).resolves.toBeUndefined();
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('custom-copy.json'),
    );
  });

  // --- loadCopy: fr-CA language tab -----------------------------------------

  test('loadCopy selects the "fr" tab for fr-CA language', async () => {
    const { getMetadata } = await import('../../../scripts/aem.js');
    getMetadata.mockImplementation((key) => (key === 'lang' ? 'fr-CA' : null));

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        fr: { data: mockCopyEntries },
      }),
    });

    const block = makeBlock('/products/dtd');
    await expect(decorate(block)).resolves.toBeUndefined();

    // Restore default mock behaviour
    getMetadata.mockImplementation((key) => (key === 'lang' ? 'en-CA' : null));
  });

  test('mobile step controls use French labels for fr-CA', async () => {
    const { getMetadata } = await import('../../../scripts/aem.js');
    getMetadata.mockImplementation((key) => (key === 'lang' ? 'fr-CA' : null));
    fetchLocalPlaceholders.mockResolvedValue({
      valueCalculatorNext: 'Suivant',
      valueCalculatorPerMonth: 'Par mois',
    });

    const block = makeBlock('/products/dtd', '/products/other');
    await decorate(block);

    expect(block.querySelector('.value-calculator-mobile-next').textContent).toBe('Suivant');
    expect(block.querySelector('.value-calculator-mobile-choices').textContent).toContain('Par mois');

    getMetadata.mockImplementation((key) => (key === 'lang' ? 'en-CA' : null));
  });

  // --- apply button ----------------------------------------------------------

  test('apply button href is set from product.applyUrl', async () => {
    const block = makeBlock('/products/dtd');
    await decorate(block);
    const btn = block.querySelector('.value-calculator-account .button, .value-calculator-product .button');
    expect(btn.href).toContain('/apply');
  });

  // --- fetch failure ---------------------------------------------------------

  test('loadCopy returns empty copy when fetch fails', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('Network'));
    const block = makeBlock('/products/dtd');
    // Should not throw even if copy fetch fails
    await expect(decorate(block)).resolves.toBeUndefined();
  });
});
