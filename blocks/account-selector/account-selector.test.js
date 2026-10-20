import decorate, { slugFor, guess } from './account-selector.js';
import applyConfig from '../../scripts/config.js';
import { getProducts } from '../../utils/products.js';

// Polyfill AbortSignal.timeout — jsdom may not provide it
if (typeof AbortSignal !== 'undefined' && !AbortSignal.timeout) {
  AbortSignal.timeout = () => AbortSignal.abort();
}

jest.mock('../../utils/dom.js', () => ({
  escapeHtml: jest.fn((s) => String(s)),
  safeUrl: jest.fn((s) => String(s)),
}));

jest.mock('../../utils/products.js', () => ({
  getProduct: jest.fn().mockResolvedValue(null),
  getProducts: jest.fn().mockResolvedValue([]),
  pickHighlights: jest.fn(() => []),
  isPrice: jest.fn(() => false),
}));

jest.mock('../../utils/footnotes.js', () => ({
  footnoteSup: jest.fn(() => ''),
  expandRefs: jest.fn((s) => s),
  resolveRefLinks: jest.fn(),
}));

// ---------------------------------------------------------------------------
// slugFor
// ---------------------------------------------------------------------------

describe('slugFor', () => {
  test('"VIP Account" → vip-banking', () => {
    expect(slugFor('VIP Account')).toBe('vip-banking');
  });

  test('"vip" (lowercase) → vip-banking', () => {
    expect(slugFor('vip')).toBe('vip-banking');
  });

  test('"Signature No Limit" → signature-no-limit', () => {
    expect(slugFor('Signature No Limit')).toBe('signature-no-limit');
  });

  test('"Sans Limite" → signature-no-limit', () => {
    expect(slugFor('Sans Limite')).toBe('signature-no-limit');
  });

  test('"Day to Day Banking" → day-to-day-banking', () => {
    expect(slugFor('Day to Day Banking')).toBe('day-to-day-banking');
  });

  test('"Compte courant" → day-to-day-banking', () => {
    expect(slugFor('Compte courant')).toBe('day-to-day-banking');
  });

  test('"Advantage Banking" → advantage-banking', () => {
    expect(slugFor('Advantage Banking')).toBe('advantage-banking');
  });

  test('"Avantage" → advantage-banking', () => {
    expect(slugFor('Avantage')).toBe('advantage-banking');
  });

  test('unknown name → undefined', () => {
    expect(slugFor('Unknown Account')).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// guess
// ---------------------------------------------------------------------------

describe('guess', () => {
  test('additionalAccounts=Yes → vip-banking (highest priority)', () => {
    expect(guess({
      additionalAccounts: 'Yes',
      creditCardFee: 'Yes',
      safeDepositBox: 'Yes',
      numDebits: 5,
      isStudent: 'No',
      isNewcomer: 'No',
    })).toBe('vip-banking');
  });

  test('creditCardFee=Yes → signature-no-limit', () => {
    expect(guess({
      additionalAccounts: 'No',
      creditCardFee: 'Yes',
      safeDepositBox: 'No',
      numDebits: 5,
      isStudent: 'No',
      isNewcomer: 'No',
    })).toBe('signature-no-limit');
  });

  test('safeDepositBox=Yes → signature-no-limit', () => {
    expect(guess({
      additionalAccounts: 'No',
      creditCardFee: 'No',
      safeDepositBox: 'Yes',
      numDebits: 5,
      isStudent: 'No',
      isNewcomer: 'No',
    })).toBe('signature-no-limit');
  });

  test('numDebits<=12, not student, not newcomer → day-to-day-banking', () => {
    expect(guess({
      additionalAccounts: 'No',
      creditCardFee: 'No',
      safeDepositBox: 'No',
      numDebits: 12,
      isStudent: 'No',
      isNewcomer: 'No',
    })).toBe('day-to-day-banking');
  });

  test('numDebits=0, not student, not newcomer → day-to-day-banking', () => {
    expect(guess({
      additionalAccounts: 'No',
      creditCardFee: 'No',
      safeDepositBox: 'No',
      numDebits: 0,
      isStudent: 'No',
      isNewcomer: 'No',
    })).toBe('day-to-day-banking');
  });

  test('numDebits>12 → advantage-banking', () => {
    expect(guess({
      additionalAccounts: 'No',
      creditCardFee: 'No',
      safeDepositBox: 'No',
      numDebits: 13,
      isStudent: 'No',
      isNewcomer: 'No',
    })).toBe('advantage-banking');
  });

  test('isStudent=Yes with low debits → advantage-banking (not day-to-day)', () => {
    expect(guess({
      additionalAccounts: 'No',
      creditCardFee: 'No',
      safeDepositBox: 'No',
      numDebits: 5,
      isStudent: 'Yes',
      isNewcomer: 'No',
    })).toBe('advantage-banking');
  });

  test('isNewcomer=Yes with low debits → advantage-banking (not day-to-day)', () => {
    expect(guess({
      additionalAccounts: 'No',
      creditCardFee: 'No',
      safeDepositBox: 'No',
      numDebits: 5,
      isStudent: 'No',
      isNewcomer: 'Yes',
    })).toBe('advantage-banking');
  });

  test('no special conditions → advantage-banking as fallback', () => {
    expect(guess({
      additionalAccounts: 'No',
      creditCardFee: 'No',
      safeDepositBox: 'No',
      numDebits: 99,
      isStudent: 'No',
      isNewcomer: 'No',
    })).toBe('advantage-banking');
  });
});

// ---------------------------------------------------------------------------
// decorate
// ---------------------------------------------------------------------------

/** Advance the form `n` steps by dispatching submit events synchronously. */
function advanceSteps(form, n) {
  for (let i = 0; i < n; i += 1) {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }
}

/** Wait for microtasks and a macrotask tick so async handlers resolve. */
const flush = () => new Promise((resolve) => { setTimeout(resolve, 50); });

describe('decorate', () => {
  let originalScrollIntoView;

  beforeEach(() => {
    // Ensure AbortSignal.timeout exists (jsdom may not provide it)
    if (!AbortSignal.timeout) AbortSignal.timeout = () => AbortSignal.abort();

    // applyConfig (auto-mocked via moduleNameMapper) must inject TEMPLATE and return {}
    applyConfig.mockImplementation((block, template) => {
      block.innerHTML = template;
      return {};
    });

    // scrollIntoView is not implemented in jsdom
    originalScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = jest.fn();

    // Default fetch: loadCopy returns empty copy sheet
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: [] }),
    });
  });

  afterEach(() => {
    Element.prototype.scrollIntoView = originalScrollIntoView;
    delete global.fetch;
    applyConfig.mockReset();
    jest.clearAllMocks();
  });

  test('renders form and results container', async () => {
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('form.account-selector-form')).not.toBeNull();
    expect(block.querySelector('.account-selector-results')).not.toBeNull();
  });

  test('show(0): back button hidden, first fieldset visible, rest hidden', async () => {
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.account-selector-back').hidden).toBe(true);
    const steps = [...block.querySelectorAll('fieldset')];
    expect(steps[0].hidden).toBe(false);
    steps.slice(1).forEach((s) => expect(s.hidden).toBe(true));
  });

  test('submitting on a non-last step advances to step 1', async () => {
    const block = document.createElement('div');
    await decorate(block);
    const form = block.querySelector('form');
    advanceSteps(form, 1);
    const steps = [...block.querySelectorAll('fieldset')];
    expect(steps[0].hidden).toBe(true);
    expect(steps[1].hidden).toBe(false);
    expect(block.querySelector('.account-selector-back').hidden).toBe(false);
  });

  test('back button returns to the previous step', async () => {
    const block = document.createElement('div');
    await decorate(block);
    const form = block.querySelector('form');
    advanceSteps(form, 1);
    block.querySelector('.account-selector-back').click();
    const steps = [...block.querySelectorAll('fieldset')];
    expect(steps[0].hidden).toBe(false);
    expect(block.querySelector('.account-selector-back').hidden).toBe(true);
  });

  test('plus stepper increments input value', async () => {
    const block = document.createElement('div');
    await decorate(block);
    const form = block.querySelector('form');
    const trans = form.elements.transactions;
    expect(trans.value).toBe('0');
    block.querySelector('.account-selector-plus').click();
    expect(trans.value).toBe('1');
  });

  test('minus stepper does not go below minimum', async () => {
    const block = document.createElement('div');
    await decorate(block);
    const minus = block.querySelector('.account-selector-minus');
    const form = block.querySelector('form');
    const trans = form.elements.transactions;
    minus.click(); // already at 0, should stay at 0
    expect(trans.value).toBe('0');
  });

  test('range slider input syncs value to transactions', async () => {
    const block = document.createElement('div');
    await decorate(block);
    const form = block.querySelector('form');
    const range = block.querySelector('input[type=range]');
    range.value = '10';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    expect(form.elements.transactions.value).toBe('10');
  });

  test('transactions input change syncs to range slider, capped at 25', async () => {
    const block = document.createElement('div');
    await decorate(block);
    const form = block.querySelector('form');
    const range = block.querySelector('input[type=range]');
    const trans = form.elements.transactions;
    trans.value = '30';
    trans.dispatchEvent(new Event('input', { bubbles: true }));
    expect(range.value).toBe('25');
  });

  test('data-sum inputs update transactions total and range', async () => {
    const block = document.createElement('div');
    await decorate(block);
    const form = block.querySelector('form');
    const sumInputs = [...block.querySelectorAll('[data-sum]')];
    expect(sumInputs.length).toBeGreaterThan(0);
    sumInputs[0].value = '5';
    sumInputs[0].dispatchEvent(new Event('input', { bubbles: true }));
    const range = block.querySelector('input[type=range]');
    expect(form.elements.transactions.value).toBe('5');
    expect(range.value).toBe('5');
  });

  test('submitting on last step shows results and hides form', async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ data: [] }) })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ result_code: 0, result_content: { recommended: 'Day to Day Banking' } }),
      });

    const block = document.createElement('div');
    await decorate(block);
    const form = block.querySelector('form');
    const steps = [...block.querySelectorAll('fieldset')];

    advanceSteps(form, steps.length - 1);
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();

    expect(block.querySelector('.account-selector-results').hidden).toBe(false);
    expect(form.hidden).toBe(true);
  });

  test('recommend falls back to guess() when fetch throws', async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ data: [] }) })
      .mockRejectedValueOnce(new Error('Network error'));

    const block = document.createElement('div');
    await decorate(block);
    const form = block.querySelector('form');
    const steps = [...block.querySelectorAll('fieldset')];

    advanceSteps(form, steps.length - 1);
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();

    // results should still be shown via the guess() fallback
    expect(block.querySelector('.account-selector-results').hidden).toBe(false);
  });

  test('recommend falls back to guess() when API returns bad result_code', async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ data: [] }) })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ result_code: 1, result_content: {} }),
      });

    const block = document.createElement('div');
    await decorate(block);
    const form = block.querySelector('form');
    const steps = [...block.querySelectorAll('fieldset')];

    advanceSteps(form, steps.length - 1);
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();

    expect(block.querySelector('.account-selector-results').hidden).toBe(false);
  });

  test('edit button hides results and shows form again at step 0', async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ data: [] }) })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ result_code: 0, result_content: { recommended: 'Advantage Banking' } }),
      });

    const block = document.createElement('div');
    await decorate(block);
    const form = block.querySelector('form');
    const steps = [...block.querySelectorAll('fieldset')];

    advanceSteps(form, steps.length - 1);
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();

    const results = block.querySelector('.account-selector-results');
    expect(results.hidden).toBe(false);

    block.querySelector('.account-selector-results > button').click();

    expect(results.hidden).toBe(true);
    expect(form.hidden).toBe(false);
    // back to step 0
    expect(block.querySelector('.account-selector-back').hidden).toBe(true);
  });

  test('prefill from URL sets transactions input value', async () => {
    window.history.pushState({}, '', '?transactions=7');
    try {
      const block = document.createElement('div');
      await decorate(block);
      const form = block.querySelector('form');
      expect(form.elements.transactions.value).toBe('7');
    } finally {
      window.history.pushState({}, '', '/');
    }
  });

  test('productCard is rendered when getProducts returns products', async () => {
    getProducts.mockResolvedValueOnce([{
      name: 'Day to Day Banking',
      slug: 'day-to-day-banking',
      tagline: 'Everyday banking made simple',
      fees: [{ displayValue: '$4.00', footnotes: '' }],
      applyUrl: '/apply',
      productPage: '/products/day-to-day-banking',
    }]);

    const block = document.createElement('div');
    await decorate(block);

    const cards = block.querySelector('.account-selector-cards');
    expect(cards.children.length).toBe(1);
    expect(cards.children[0].dataset.slug).toBe('day-to-day-banking');
    expect(cards.children[0].dataset.name).toBe('Day to Day Banking');
  });

  test('productCard with applyUrl renders open-account link', async () => {
    getProducts.mockResolvedValueOnce([{
      name: 'Advantage Banking',
      slug: 'advantage-banking',
      tagline: 'Great for frequent users',
      fees: [],
      applyUrl: '/apply/advantage',
      productPage: '/products/advantage',
    }]);

    const block = document.createElement('div');
    await decorate(block);

    const li = block.querySelector('.account-selector-cards > li');
    expect(li).not.toBeNull();
    expect(li.querySelector('a.button.primary')).not.toBeNull();
  });

  test('product refs from block links are loaded individually', async () => {
    const { getProduct } = await import('../../utils/products.js');
    getProduct.mockResolvedValueOnce({
      name: 'VIP Banking',
      slug: 'vip-banking',
      tagline: 'Premium banking',
      fees: [{ displayValue: '$30.00', footnotes: '' }],
      applyUrl: null,
      productPage: '/products/vip',
    });

    const block = document.createElement('div');
    // Add a product link to the block before decorate
    const a = document.createElement('a');
    a.href = '/products/vip-banking';
    block.append(a);

    await decorate(block);

    const cards = block.querySelector('.account-selector-cards');
    expect(cards.children.length).toBe(1);
    expect(cards.children[0].dataset.slug).toBe('vip-banking');
  });

  test('change event re-enables disabled next button', async () => {
    const block = document.createElement('div');
    block.classList.add('short'); // short mode disables next when no input checked
    await decorate(block);
    const next = block.querySelector('[type=submit]');
    const form = block.querySelector('form');
    // Trigger change to re-enable
    form.dispatchEvent(new Event('change', { bubbles: true }));
    expect(next.disabled).toBe(false);
  });

  test('decorate does not throw when fetch for copy sheet fails', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
    const block = document.createElement('div');
    await expect(decorate(block)).resolves.not.toThrow();
  });
});
