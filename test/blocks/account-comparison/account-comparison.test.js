import decorate from '../../../blocks/account-comparison/account-comparison.js';
import { getProduct } from '../../../utils/products.js';
import { trackProduct } from '../../../scripts/ecommerce-analytics.js';

jest.mock('../../../utils/products.js', () => ({
  getProduct: jest.fn().mockResolvedValue(null),
  offerLegalPage: jest.fn(() => ''),
}));

jest.mock('../../../utils/dom.js', () => ({
  createElement: jest.fn((tag, attrs, children) => {
    const el = document.createElement(tag);
    if (attrs) Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    if (children != null) el.append(typeof children === 'string' ? children : String(children));
    return el;
  }),
  escapeHtml: jest.fn((s) => String(s)),
  safeUrl: jest.fn((s) => String(s)),
}));

jest.mock('../../../utils/footnotes.js', () => ({
  footnoteSup: jest.fn(() => ''),
  stripRefs: jest.fn((s) => s),
  refIds: jest.fn(() => []),
  resolveRefLinks: jest.fn().mockResolvedValue(undefined),
}));

/** Build a detached block div from row/cell HTML strings. */
function makeBlock(...rows) {
  const block = document.createElement('div');
  rows.forEach((cells) => {
    const row = document.createElement('div');
    cells.forEach((html) => {
      const cell = document.createElement('div');
      cell.innerHTML = html;
      row.append(cell);
    });
    block.append(row);
  });
  return block;
}

describe('account-comparison decorate — smoke test', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getProduct.mockResolvedValue(null);
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: [] }),
    });
  });

  afterEach(() => {
    delete global.fetch;
    jest.restoreAllMocks();
  });

  test('does not throw with a minimal 2-cell block', async () => {
    const block = makeBlock(['Label', 'Value']);
    await expect(decorate(block)).resolves.not.toThrow();
  });

  test('replaces block content with a table', async () => {
    const block = makeBlock(['Feature', 'Account A'], ['Row 1', 'Yes']);
    await decorate(block);
    expect(block.querySelector('table')).not.toBeNull();
  });

  test('only populated header cells have scope and header roles', async () => {
    const block = makeBlock(
      ['', 'Account A', 'Account B'],
      ['', '<p>Offer A</p>', '<p>Offer B</p>'],
      ['Monthly fee', '$4', '$12'],
    );
    await decorate(block);

    expect(block.querySelectorAll('td[scope]')).toHaveLength(0);
    expect(block.querySelectorAll('th')).toHaveLength(3);
    expect(block.querySelectorAll('th:empty')).toHaveLength(0);
    expect(block.querySelectorAll('thead th[scope="col"][role="columnheader"]')).toHaveLength(2);
    expect(block.querySelectorAll('tbody th[scope="row"][role="rowheader"]')).toHaveLength(1);
    expect(block.querySelectorAll('td[data-empty][role="cell"]')).toHaveLength(2);
    expect(block.querySelector('tbody td[data-col="1"]').textContent).toBe('Offer A');
  });

  test('keeps spanning values and group toggles working', async () => {
    const block = makeBlock(
      ['Feature', 'Account A', 'Account B'],
      ['Group 1'],
      ['Shared benefit', '<p>Included</p>'],
      ['Group 2'],
      ['Monthly fee', '$4', '$12'],
      ['Group 3'],
      ['Extra fee', '$1', '$2'],
    );
    await decorate(block);

    const groups = [...block.querySelectorAll('.account-comparison-group')];
    expect(block.querySelector('td[data-span]').colSpan).toBe(2);
    expect(block.querySelectorAll('td[scope]')).toHaveLength(0);
    expect(groups[0].nextElementSibling.hidden).toBe(false);
    expect(groups[2].nextElementSibling.hidden).toBe(true);

    const button = groups[2].querySelector('button');
    button.click();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(groups[2].nextElementSibling.hidden).toBe(false);
    button.click();
    expect(groups[2].nextElementSibling.hidden).toBe(true);
  });

  test('keeps mobile column selection and swapping working with empty corner cells', async () => {
    const block = makeBlock(
      ['', 'Account A', 'Account B', 'Account C', 'Account D'],
      ['Monthly fee', '$4', '$12', '$17', '$30'],
    );
    await decorate(block);

    const [first, second] = block.querySelectorAll('select');
    expect([...first.options].map((option) => option.textContent))
      .toEqual(['Account A', 'Account B', 'Account C', 'Account D']);
    first.value = '4';
    first.dispatchEvent(new Event('change'));
    expect(block.querySelector('thead [data-col="4"]').dataset.pos).toBe('0');
    expect(block.querySelector('thead [data-col="1"]').classList.contains('account-comparison-hidden')).toBe(true);

    second.value = '4';
    second.dispatchEvent(new Event('change'));
    expect(first.value).toBe('2');
    expect(second.value).toBe('4');
    expect(block.querySelector('thead [data-col="2"]').dataset.pos).toBe('0');
    expect(block.querySelector('thead [data-col="4"]').dataset.pos).toBe('1');
  });

  test('tracks each structured product against its data cell, not the empty row-label cell', async () => {
    const products = ['A', 'B'].map((name) => ({
      name: `Account ${name}`,
      tagline: `Tagline ${name}`,
      productPage: `/accounts/${name.toLowerCase()}`,
      applyUrl: `/apply/${name.toLowerCase()}`,
      fees: [{ displayValue: '$4' }],
    }));
    getProduct.mockResolvedValueOnce(products[0]).mockResolvedValueOnce(products[1]);
    const block = makeBlock(
      ['', '<a href="/products/a">/products/a</a>', '<a href="/products/b">/products/b</a>'],
      ['Monthly fee', '$4', '$4'],
    );
    await decorate(block);

    const row = block.querySelector('.account-comparison-products');
    expect(row.firstElementChild.matches('td[data-empty]')).toBe(true);
    expect(trackProduct).toHaveBeenCalledTimes(2);
    products.forEach((product, index) => {
      expect(trackProduct).toHaveBeenNthCalledWith(
        index + 1,
        row.querySelector(`[data-col="${index + 1}"]`),
        product,
        { list: block, listTarget: row, index },
      );
    });
  });
});
