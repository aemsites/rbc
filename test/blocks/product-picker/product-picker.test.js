import decorate from '../../../blocks/product-picker/product-picker.js';
import {
  getProduct, monthlyFees, pickHighlights, keyList, isPrice,
} from '../../../utils/products.js';
import { resolveRefLinks } from '../../../utils/footnotes.js';
import { trackProduct, selectProduct } from '../../../scripts/ecommerce-analytics.js';

jest.mock('../../../utils/products.js', () => ({
  getProduct: jest.fn(),
  monthlyFees: jest.fn(),
  pickHighlights: jest.fn(),
  keyList: jest.fn(),
  isPrice: jest.fn(),
  calculatorLink: jest.fn(() => null),
  rebateFootnotes: jest.fn((product, own) => own),
}));

jest.mock('../../../scripts/scripts.js', () => ({
  decorateIcons: jest.fn(),
}));

jest.mock('../../../utils/footnotes.js', () => ({
  footnoteSup: jest.fn().mockReturnValue(''),
  expandRefs: jest.fn((text) => text || ''),
  resolveRefLinks: jest.fn().mockResolvedValue(undefined),
}));

const PRODUCT = {
  name: 'Day-to-Day Banking',
  category: 'chequing',
  categoryLabel: 'Chequing',
  tagline: 'No monthly fee',
  productPage: '/products/day-to-day',
  applyUrl: 'https://apply.rbc.com/d2d',
  fees: [{
    label: 'Monthly fee', displayValue: '$0', amount: 0, footnotes: '',
  }],
  highlights: [],
  note: '',
  slug: 'day-to-day',
};

const PRODUCT2 = {
  name: 'Signature No Limit',
  category: 'chequing',
  categoryLabel: 'Chequing',
  tagline: 'Unlimited transactions',
  productPage: '/products/signature',
  applyUrl: 'https://apply.rbc.com/sig',
  fees: [{
    label: 'Monthly fee', displayValue: '$10', amount: 10, footnotes: '',
  }],
  highlights: [],
  note: '',
  slug: 'signature',
};

function makeBlock(options = {}) {
  const block = document.createElement('div');

  if (options.intro) {
    const introRow = document.createElement('div');
    const introCell = document.createElement('div');
    introCell.innerHTML = options.intro;
    introRow.append(introCell);
    block.append(introRow);
  }

  const hrefs = options.hrefs || ['/products/day-to-day'];
  hrefs.forEach((href) => {
    const row = document.createElement('div');
    const cell1 = document.createElement('div');
    const a = document.createElement('a');
    a.href = href;
    a.textContent = href.split('/').pop();
    cell1.append(a);
    const cell2 = document.createElement('div');
    row.append(cell1, cell2);
    block.append(row);
  });

  return block;
}

beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, json: jest.fn() });
  getProduct.mockResolvedValue(undefined);
  monthlyFees.mockReturnValue({
    regular: '$0', rebate: '', regularFootnotes: '', rebateFootnotes: '',
  });
  pickHighlights.mockReturnValue([]);
  keyList.mockReturnValue([]);
  isPrice.mockReturnValue(true);
  document.body.innerHTML = '';
});

afterEach(() => {
  delete global.fetch;
  jest.clearAllMocks();
  document.body.innerHTML = '';
});

describe('product-picker decorate', () => {
  test('smoke: resolves without throwing when fetch fails', async () => {
    const block = document.createElement('div');
    const row = document.createElement('div');
    const cell = document.createElement('div');
    const a = document.createElement('a');
    a.setAttribute('href', '/products/test-account');
    a.textContent = 'Test Account';
    cell.append(a);
    const cell2 = document.createElement('div');
    row.append(cell, cell2);
    block.append(row);

    await expect(decorate(block)).resolves.toBeUndefined();
  });

  test('returns early when no products are found', async () => {
    getProduct.mockResolvedValue(undefined);
    const block = makeBlock();
    await decorate(block);
    expect(block.querySelector('.product-picker-list')).toBeNull();
  });

  test('renders picker list and detail card when product found', async () => {
    getProduct.mockResolvedValue({ ...PRODUCT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    expect(block.querySelector('.product-picker-list')).not.toBeNull();
    expect(block.querySelector('.product-picker-detail')).not.toBeNull();
  });

  test('renders one option per product', async () => {
    getProduct.mockResolvedValue({ ...PRODUCT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    const options = block.querySelectorAll('.product-picker-option');
    expect(options.length).toBe(1);
  });

  test('first option radio is checked by default', async () => {
    getProduct.mockResolvedValue({ ...PRODUCT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    const input = block.querySelector('.product-picker-option input[type=radio]');
    expect(input).not.toBeNull();
    expect(input.checked).toBe(true);
  });

  test('options group has role radiogroup', async () => {
    getProduct.mockResolvedValue({ ...PRODUCT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    const group = block.querySelector('.product-picker-options');
    expect(group.getAttribute('role')).toBe('radiogroup');
  });

  test('detail card has aria-live polite', async () => {
    getProduct.mockResolvedValue({ ...PRODUCT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    const card = block.querySelector('.product-picker-detail');
    expect(card.getAttribute('aria-live')).toBe('polite');
  });

  test('intro row is added when no product link present', async () => {
    getProduct.mockResolvedValue({ ...PRODUCT });
    const block = makeBlock({ intro: '<h2>Choose your account</h2>' });
    document.body.append(block);
    await decorate(block);
    expect(block.querySelector('.product-picker-intro')).not.toBeNull();
    expect(block.querySelector('.product-picker-intro h2')).not.toBeNull();
  });

  test('aria-label comes from intro heading text', async () => {
    getProduct.mockResolvedValue({ ...PRODUCT });
    const block = makeBlock({ intro: '<h2>Pick an account</h2>' });
    document.body.append(block);
    await decorate(block);
    const group = block.querySelector('.product-picker-options');
    expect(group.getAttribute('aria-label')).toBe('Pick an account');
  });

  test('aria-label falls back to placeholder when no intro heading', async () => {
    getProduct.mockResolvedValue({ ...PRODUCT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    const group = block.querySelector('.product-picker-options');
    // ph is {} from mock so falls back to hardcoded default
    expect(group.getAttribute('aria-label')).toBe('Choose an account');
  });

  test('option price shows /mo suffix when isPrice is true', async () => {
    isPrice.mockReturnValue(true);
    getProduct.mockResolvedValue({ ...PRODUCT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    const price = block.querySelector('.product-picker-option-price');
    expect(price.textContent).toContain('/mo');
  });

  test('option price has no /mo suffix when isPrice is false', async () => {
    isPrice.mockReturnValue(false);
    monthlyFees.mockReturnValue({
      regular: 'No monthly fee', rebate: '', regularFootnotes: '', rebateFootnotes: '',
    });
    getProduct.mockResolvedValue({ ...PRODUCT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    const price = block.querySelector('.product-picker-option-price');
    expect(price.textContent).not.toContain('/mo');
  });

  test('change event on radio updates detail card', async () => {
    getProduct.mockResolvedValue({ ...PRODUCT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);

    const card = block.querySelector('.product-picker-detail');
    card.innerHTML = '';

    const input = block.querySelector('.product-picker-option input');
    input.dispatchEvent(new Event('change'));

    expect(card.innerHTML).not.toBe('');
    expect(trackProduct).toHaveBeenCalled();
    expect(selectProduct).toHaveBeenCalled();
  });

  test('change event calls resolveRefLinks on card', async () => {
    getProduct.mockResolvedValue({ ...PRODUCT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);

    resolveRefLinks.mockClear();
    const input = block.querySelector('.product-picker-option input');
    input.dispatchEvent(new Event('change'));
    expect(resolveRefLinks).toHaveBeenCalled();
  });

  test('renders two options when two product hrefs provided', async () => {
    getProduct.mockImplementation((href) => {
      if (href.includes('day-to-day')) return Promise.resolve({ ...PRODUCT });
      if (href.includes('signature')) return Promise.resolve({ ...PRODUCT2 });
      return Promise.resolve(undefined);
    });
    const block = makeBlock({ hrefs: ['/products/day-to-day', '/products/signature'] });
    document.body.append(block);
    await decorate(block);
    const options = block.querySelectorAll('.product-picker-option');
    expect(options.length).toBe(2);
    // Only first is checked
    const inputs = block.querySelectorAll('.product-picker-option input');
    expect(inputs[0].checked).toBe(true);
    expect(inputs[1].checked).toBe(false);
  });

  test('detail shows includes section when pickHighlights returns items', async () => {
    pickHighlights.mockReturnValue([{ text: 'Unlimited transactions', icon: '', url: '' }]);
    getProduct.mockResolvedValue({ ...PRODUCT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    const card = block.querySelector('.product-picker-detail');
    expect(card.querySelector('.product-picker-includes')).not.toBeNull();
    expect(card.querySelector('ul')).not.toBeNull();
  });

  test('detail shows rebate line when monthlyFees has rebate', async () => {
    monthlyFees.mockReturnValue({
      regular: '$4', rebate: '$0', regularFootnotes: '', rebateFootnotes: '',
    });
    getProduct.mockResolvedValue({ ...PRODUCT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    const card = block.querySelector('.product-picker-detail');
    expect(card.querySelector('.product-picker-head').innerHTML).toContain('$0');
  });

  test('trackProduct called for each option in tracking loop', async () => {
    getProduct.mockResolvedValue({ ...PRODUCT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    // trackProduct is called per option + once for initial card
    expect(trackProduct).toHaveBeenCalledTimes(2);
  });
});

describe('product-picker row overrides', () => {
  test('authored tagline, name, list and button replace the record values, and a pick is announced', async () => {
    getProduct.mockResolvedValueOnce({ ...PRODUCT }).mockResolvedValueOnce({ ...PRODUCT2 });
    const block = makeBlock({ hrefs: ['/products/day-to-day', '/products/signature'] });
    const cell = block.children[1].firstElementChild;
    cell.insertAdjacentHTML('beforeend', '<h3>RBC Signature No Limit Banking</h3><p>Unlimited debits, no guesswork.</p>'
      + '<ul><li>Authored perk</li></ul><p><a href="https://apply.rbc.com/sig-page">Open Signature No Limit Banking Account</a></p>');
    document.body.append(block);
    await decorate(block);
    const option = block.querySelectorAll('.product-picker-option')[1];
    expect(option.querySelector('.product-picker-tagline').textContent).toBe('Unlimited debits, no guesswork.');
    expect(option.querySelector('.product-picker-option-name').textContent).toBe('RBC Signature No Limit Banking');
    const announced = jest.fn();
    document.addEventListener('product-select', announced);
    const input = option.querySelector('input');
    input.checked = true;
    input.dispatchEvent(new Event('change'));
    const card = block.querySelector('.product-picker-detail');
    expect(card.querySelector('li').textContent).toBe('Authored perk');
    expect(card.querySelector('.button').textContent).toBe('Open Signature No Limit Banking Account');
    expect(announced.mock.calls[0][0].detail.href).toBe('https://apply.rbc.com/sig-page');
  });
});
