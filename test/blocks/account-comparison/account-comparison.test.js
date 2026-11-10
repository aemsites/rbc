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

  test.each([
    ['Transactions', 'Accessing Your Account', 'Open Account', 'Learn More'],
    ['Opérations', 'Accès à vos comptes', 'Ouvrir un compte', 'Renseignez-vous'],
  ])('starts collapsed groups independently for %s / %s', async (first, second, open, learn) => {
    const block = makeBlock(
      ['Feature', 'Account A', 'Account B', 'Account C'],
      ['Monthly fee', 'Free', 'Free', 'Free'],
      [first],
      ['Transfers', '<a href="/transfers">Free transfers</a>'],
      ['Debit fee', '$2', '$3', '$4'],
      [second],
      ['Online banking', 'Free', 'Free', 'Free'],
      ['', `<a href="/open-a">${open}</a>`, `<a href="/open-b">${open}</a>`, `<a href="/open-c">${open}</a>`],
      ['', `<a href="/account-a">${learn}</a>`, `<a href="/account-b">${learn}</a>`, `<a href="/account-c">${learn}</a>`],
    );
    block.classList.add('collapsed');
    await decorate(block);

    const rows = [...block.querySelectorAll('tbody tr')];
    const buttons = [...block.querySelectorAll('.account-comparison-group button')];
    expect(rows.map((row) => row.hidden)).toEqual([
      false, false, true, true, false, true, true, false,
    ]);
    expect(buttons.map((button) => button.getAttribute('aria-expanded'))).toEqual(['false', 'false']);
    expect(rows[2].querySelector('td[data-span]').colSpan).toBe(3);
    expect(rows.at(-1).classList.contains('account-comparison-footer')).toBe(true);

    buttons[0].click();
    expect(rows.map((row) => row.hidden)).toEqual([
      false, false, false, false, false, true, true, false,
    ]);
    buttons[1].click();
    expect(rows.every((row) => !row.hidden)).toBe(true);
    buttons[0].click();
    expect(buttons.map((button) => button.getAttribute('aria-expanded'))).toEqual(['false', 'true']);
    expect(rows[2].hidden).toBe(true);
    expect(rows[3].hidden).toBe(true);
    expect(rows[5].hidden).toBe(false);
    buttons[1].click();
    expect(rows[6].hidden).toBe(true);
    expect(rows.at(-1).hidden).toBe(false);

    const [select] = block.querySelectorAll('select');
    select.value = '3';
    select.dispatchEvent(new Event('change'));
    expect(rows[2].hidden).toBe(true);
    expect(rows.at(-1).hidden).toBe(false);
  });

  test('collapses additional groups without treating a lone action row as a footer', async () => {
    const block = makeBlock(
      ['Feature', 'Account A'],
      ['Group 1'],
      ['Fee', '$1'],
      ['Group 2'],
      ['Fee', '$2'],
      ['Group 3'],
      ['Fee', '$3'],
      ['', '<a href="/open">Open Account</a>'],
    );
    block.classList.add('collapsed');
    await decorate(block);

    const groups = [...block.querySelectorAll('.account-comparison-group')];
    expect(groups).toHaveLength(3);
    groups.forEach((group) => {
      expect(group.querySelector('button').getAttribute('aria-expanded')).toBe('false');
      expect(group.nextElementSibling.hidden).toBe(true);
    });
    expect(block.querySelector('.account-comparison-footer')).toBeNull();
    expect(block.querySelector('tbody').lastElementChild.hidden).toBe(true);
  });

  test('leaves overview rows visible when collapsed content has no groups', async () => {
    const block = makeBlock(['Feature', 'Account A'], ['Monthly fee', 'Free']);
    block.classList.add('collapsed');
    await decorate(block);
    expect(block.querySelector('.account-comparison-group')).toBeNull();
    expect(block.querySelector('tbody tr').hidden).toBe(false);
  });

  test('does not change final action row grouping without the collapsed variant', async () => {
    const block = makeBlock(
      ['Feature', 'Account A'],
      ['Group 1'],
      ['Group 2'],
      ['Group 3'],
      ['', '<a href="/open">Open Account</a>'],
      ['', '<a href="/account">Learn More</a>'],
    );
    await decorate(block);
    expect(block.querySelector('.account-comparison-footer')).toBeNull();
    expect(block.querySelector('tbody').lastElementChild.hidden).toBe(true);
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
