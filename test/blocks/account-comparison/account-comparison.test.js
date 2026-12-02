import decorate from '../../../blocks/account-comparison/account-comparison.js';
import { getProduct, pickHighlights } from '../../../utils/products.js';
import { trackProduct } from '../../../scripts/ecommerce-analytics.js';
import { resolveRefLinks } from '../../../utils/footnotes.js';

jest.mock('../../../utils/products.js', () => ({
  getProduct: jest.fn().mockResolvedValue(null),
  offerLegalPage: jest.fn(() => ''),
  pickHighlights: jest.fn((product) => product.highlights || []),
}));

jest.mock('../../../utils/dom.js', () => ({
  createElement: jest.fn((tag, attrs, children) => {
    const el = document.createElement(tag);
    if (attrs) {
      Object.entries(attrs).forEach(([k, v]) => {
        if (v !== undefined && v !== null) {
          el.setAttribute(k, v);
        }
      });
    }
    const append = (child) => {
      if (child == null) return;
      if (Array.isArray(child)) child.forEach(append);
      else if (child instanceof Node) el.append(child);
      else el.append(String(child));
    };
    append(children);
    return el;
  }),
  fragment: jest.fn((html) => {
    const template = document.createElement('template');
    template.innerHTML = html;
    return template.content;
  }),
  escapeHtml: jest.fn((s) => String(s)),
  safeUrl: jest.fn((s) => String(s)),
}));

jest.mock('../../../utils/footnotes.js', () => ({
  expandRefs: jest.fn((s, page) => String(s).replace(/\[\[([^\]]+)\]\]/g, (_, refs) => (
    `<sup>${refs.split(',').map((ref) => (
      `<a data-ref="${ref}"${page ? ` data-page="${page}"` : ''}></a>`
    )).join(',')}</sup>`
  ))),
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

function selectCheckbox(input) {
  input.checked = true;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function useChequingComparisonPath() {
  window.history.replaceState({}, '', '/bank-accounts/chequing-accounts/compare-chequing-accounts');
}

describe('account-comparison decorate — smoke test', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getProduct.mockResolvedValue(null);
    window.placeholders = {};
    window.history.replaceState({}, '', '/');
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: [{ Key: 'Choose an account', Text: 'Choose an account' }] }),
    });
  });

  afterEach(() => {
    delete global.fetch;
    window.history.replaceState({}, '', '/');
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

  test('does not add the mobile picker to a two-account comparison', async () => {
    const block = makeBlock(
      ['Feature', 'Account A', 'Account B'],
      ['Monthly fee', '$4', '$12'],
    );
    await decorate(block);
    expect(block.querySelector('.account-comparison-picker')).toBeNull();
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

    const [select] = block.querySelectorAll('.account-comparison-picker select');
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

  test('compares exactly two selected accounts and allows changing the selection', async () => {
    const count = 2;
    const block = makeBlock(
      ['', 'Account A', 'Account B', 'Account C', 'Account D'],
      ['Monthly fee', '$4', '$12', '$17', '$30'],
    );
    useChequingComparisonPath();
    const section = document.createElement('div');
    const headingWrapper = document.createElement('div');
    headingWrapper.className = 'default-content-wrapper';
    const heading = document.createElement('h2');
    heading.textContent = 'Compare All Features';
    headingWrapper.append(heading);
    const blockWrapper = document.createElement('div');
    blockWrapper.className = 'account-comparison-wrapper';
    blockWrapper.append(block);
    section.append(headingWrapper, blockWrapper);
    await decorate(block);

    const inputs = [...block.querySelectorAll('.account-comparison-picker input')];
    const compareButton = block.querySelector('.account-comparison-submit');
    const changeButton = block.querySelector('.account-comparison-change');
    const scroll = block.querySelector('.account-comparison-scroll');
    expect(inputs).toHaveLength(4);
    expect(compareButton.disabled).toBe(true);
    inputs.slice(0, count).forEach(selectCheckbox);

    expect(compareButton.disabled).toBe(false);
    expect(compareButton.textContent).toBe('Compare All Features');
    expect(block.querySelector('[data-col="1"]').dataset.pos).toBe('0');
    expect(block.querySelector(`[data-col="${count}"]`).dataset.pos).toBe(String(count - 1));
    if (count < 4) {
      expect(block.querySelector(`[data-col="${count + 1}"]`)
        .classList.contains('account-comparison-hidden')).toBe(true);
    }

    compareButton.click();
    expect(block.querySelector('.account-comparison-picker').hidden).toBe(true);
    expect(scroll.classList.contains('account-comparison-pending')).toBe(false);
    expect(changeButton.hidden).toBe(false);
    expect(changeButton.getAttribute('aria-label')).toBe('Compare All Features');
    expect(changeButton.textContent).not.toContain('Choose an account');
    changeButton.click();
    expect(block.querySelector('.account-comparison-picker').hidden).toBe(false);
    expect(scroll.classList.contains('account-comparison-pending')).toBe(true);
  });

  test('selects an account when its tagline is clicked', async () => {
    getProduct.mockResolvedValue({
      name: 'RBC Day to Day Banking',
      tagline: 'The Essentials',
      productPage: '/products/day-to-day',
      fees: [{ displayValue: '$4', footnotes: [] }],
    });
    const block = makeBlock(
      ['', ...['Day to Day', 'Advantage', 'Signature', 'VIP'].map((name) => (
        `<a href="/products/${name.toLowerCase()}">${name} account</a>`
      ))],
      ['Monthly fee', '$4', '$12', '$17', '$30'],
    );
    useChequingComparisonPath();
    await decorate(block);

    const option = block.querySelector('.account-comparison-option');
    const input = option.querySelector('input');
    option.querySelector('.account-comparison-option-tagline').click();

    expect(input.checked).toBe(true);
    expect(block.querySelector('.account-comparison-submit').disabled).toBe(true);
  });

  test('caps mobile selection at two accounts and unlocks alternatives on deselection', async () => {
    const block = makeBlock(
      ['', 'Account A', 'Account B', 'Account C', 'Account D', 'Account E'],
      ['Monthly fee', '$4', '$12', '$17', '$30', '$40'],
    );
    useChequingComparisonPath();
    await decorate(block);

    const inputs = [...block.querySelectorAll('.account-comparison-picker input')];
    inputs.slice(0, 2).forEach(selectCheckbox);
    expect(inputs.slice(0, 2).every((input) => input.checked)).toBe(true);
    expect(block.style.getPropertyValue('--account-comparison-table-width')).toBe('100%');
    expect(inputs.slice(2).every((input) => input.disabled)).toBe(true);
    expect(block.querySelector('.account-comparison-submit').disabled).toBe(false);
    selectCheckbox(inputs[2]);
    expect(inputs[2].checked).toBe(false);
    inputs[0].checked = false;
    inputs[0].dispatchEvent(new Event('change', { bubbles: true }));
    expect(inputs.slice(2).every((input) => !input.disabled)).toBe(true);
    expect(block.querySelector('.account-comparison-submit').disabled).toBe(true);
    selectCheckbox(inputs[3]);
    expect(inputs.filter((input) => input.checked).map((input) => input.value))
      .toEqual(['2', '4']);
    expect(block.querySelector('.account-comparison-submit').disabled).toBe(false);
  });

  test('keeps selected columns in product order regardless of selection order', async () => {
    const block = makeBlock(
      ['', 'Account A', 'Account B', 'Account C', 'Account D'],
      ['Monthly fee', '$4', '$12', '$17', '$30'],
    );
    useChequingComparisonPath();
    await decorate(block);
    const inputs = [...block.querySelectorAll('.account-comparison-picker input')];
    selectCheckbox(inputs[2]);
    selectCheckbox(inputs[0]);
    expect(block.querySelector('thead [data-col="1"]').dataset.pos).toBe('0');
    expect(block.querySelector('thead [data-col="3"]').dataset.pos).toBe('1');
  });

  test('retains the two-account dropdown picker on other comparison pages', async () => {
    window.history.replaceState({}, '', '/bank-accounts/savings-accounts/compare-savings-accounts');
    const block = makeBlock(
      ['', 'Account A', 'Account B', 'Account C', 'Account D'],
      ['Monthly fee', '$4', '$12', '$17', '$30'],
    );
    await decorate(block);
    expect(block.querySelectorAll('.account-comparison-picker select')).toHaveLength(2);
    expect(block.querySelector('.account-comparison-checkbox-picker')).toBeNull();
    expect(block.classList.contains('account-comparison-compare-chequing')).toBe(false);
  });

  test('shows the sticky comparison header on desktop without mobile submission', async () => {
    const block = makeBlock(
      ['', 'Account A', 'Account B', 'Account C', 'Account D'],
      ['', ...['A', 'B', 'C', 'D'].map((name) => `<a class="button" href="/open/${name}">Open</a>`)],
      ['Monthly fee', '$4', '$12', '$17', '$30'],
    );
    useChequingComparisonPath();
    await decorate(block);

    const productRow = block.querySelector('.account-comparison-products');
    const table = block.querySelector('table');
    const scroll = block.querySelector('.account-comparison-scroll');
    jest.spyOn(productRow, 'getBoundingClientRect').mockReturnValue({ top: -10, height: 100 });
    jest.spyOn(table, 'getBoundingClientRect').mockReturnValue({ bottom: 500, width: 800 });
    jest.spyOn(scroll, 'getBoundingClientRect').mockReturnValue({ left: 20, width: 350 });
    window.dispatchEvent(new Event('scroll'));

    expect(window.innerWidth).toBeGreaterThanOrEqual(768);
    expect(scroll.classList.contains('account-comparison-pending')).toBe(true);
    expect(block.querySelector('.account-comparison-sticky').hidden).toBe(false);
    expect(block.querySelector('.account-comparison-sticky').style.top).toBe('0px');
  });

  test('positions the sticky summary below the visible sticky page title', async () => {
    const title = document.createElement('div');
    title.className = 'section sticky-title';
    const main = document.createElement('main');
    main.append(title);
    document.body.append(main);
    jest.spyOn(title, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 40 });
    const getComputedStyle = window.getComputedStyle.bind(window);
    jest.spyOn(window, 'getComputedStyle').mockImplementation((element) => (
      element === title ? { position: 'sticky' } : getComputedStyle(element)
    ));
    useChequingComparisonPath();
    const block = makeBlock(
      ['', 'Account A', 'Account B'],
      ['', '<a class="button" href="/open/a">Open</a>', '<a class="button" href="/open/b">Open</a>'],
      ['Monthly fee', '$4', '$12'],
    );
    await decorate(block);
    jest.spyOn(block.querySelector('.account-comparison-products'), 'getBoundingClientRect')
      .mockReturnValue({ top: 30, height: 100 });
    jest.spyOn(block.querySelector('table'), 'getBoundingClientRect')
      .mockReturnValue({ bottom: 500, width: 350 });
    jest.spyOn(block.querySelector('.account-comparison-scroll'), 'getBoundingClientRect')
      .mockReturnValue({ left: 20, width: 350 });
    window.dispatchEvent(new Event('scroll'));
    const sticky = block.querySelector('.account-comparison-sticky');
    expect(sticky.hidden).toBe(false);
    expect(sticky.style.top).toBe('40px');
    title.getBoundingClientRect.mockReturnValue({ top: -60, bottom: -20 });
    window.dispatchEvent(new Event('scroll'));
    expect(sticky.hidden).toBe(true);
    main.remove();
  });

  test('tracks each structured product against its data cell, not the empty row-label cell', async () => {
    const products = ['A', 'B', 'C', 'D'].map((name) => ({
      name: name === 'A' ? 'RBC Day to Day Banking account' : `Account ${name}`,
      tagline: name === 'A' ? 'The Essentials' : `Tagline ${name}`,
      productPage: `/accounts/${name.toLowerCase()}`,
      applyUrl: `/apply/${name.toLowerCase()}`,
      fees: [{ displayValue: '$4' }],
      offerBadge: ['A', 'C'].includes(name) ? '+ Get $150' : 'Special Offer',
      offerDetailsUrl: `/offers/${name.toLowerCase()}`,
      offerCaption: name === 'A' ? 'Online Only Offer' : '',
      note: { A: 'No Monthly Fee for a Year', B: 'Another offer' }[name] || '',
      highlights: name === 'A' ? [{ text: '12 debits per month' }] : [],
    }));
    products.forEach((product) => getProduct.mockResolvedValueOnce(product));
    useChequingComparisonPath();
    const block = makeBlock(
      ['', ...products.map((product) => `<a href="/products/${product.name.toLowerCase()}">/products/${product.name.toLowerCase()}</a>`)],
      ['Monthly fee', ...products.map(() => '$4')],
    );
    const wrapper = document.createElement('div');
    wrapper.append(block);
    await decorate(block);

    const row = block.querySelector('.account-comparison-products');
    expect(row.querySelector('.account-comparison-product-tagline').textContent)
      .toBe('The Essentials');
    expect(row.firstElementChild.matches('td[data-empty]')).toBe(true);
    expect(trackProduct).toHaveBeenCalledTimes(products.length);
    products.forEach((product, index) => {
      expect(trackProduct).toHaveBeenNthCalledWith(
        index + 1,
        row.querySelector(`[data-col="${index + 1}"]`),
        product,
        { list: block, listTarget: row, index },
      );
    });

    const inputs = [...block.querySelectorAll('.account-comparison-picker input')];
    expect(inputs[0].getAttribute('aria-describedby')).toBe(`${inputs[0].id}-fee`);
    expect(wrapper.classList.contains('account-comparison-chequing-wrapper')).toBe(true);
    expect(block.querySelector(`#${inputs[0].getAttribute('aria-labelledby')}`).textContent)
      .toBe('RBC Day to Day Banking');
    expect(pickHighlights).toHaveBeenCalledWith(products[0]);
    expect(block.querySelector('.account-comparison-option').textContent)
      .toContain('The Essentials');
    expect(block.querySelector('.account-comparison-option-description').textContent)
      .toBe('12 debits per month');
    const offerLinks = [...block.querySelectorAll('.account-comparison-option-offer a')];
    expect(offerLinks.slice(0, 2).map((link) => link.textContent)).toEqual([
      'Online Only Offer: No Monthly Fee for a Year',
      '+ Get $150',
    ]);
    expect(offerLinks.slice(0, 2).every((link) => link.getAttribute('href') === '/offers/a')).toBe(true);
    expect(offerLinks.every((link) => link.querySelector('em'))).toBe(true);
    expect(offerLinks[0].nextElementSibling.tagName).toBe('BR');
    expect(offerLinks[0].nextElementSibling.nextElementSibling).toBe(offerLinks[1]);
    expect([...block.querySelectorAll('.account-comparison-picker .account-comparison-option-offer')].map((offer) => (
      [...offer.querySelectorAll('a')].map((link) => link.textContent)
    ))).toEqual([
      ['Online Only Offer: No Monthly Fee for a Year', '+ Get $150'],
      ['Another offer', 'Special Offer'],
      ['+ Get $150'],
      ['Special Offer'],
    ]);
    const tableOffers = [...block.querySelectorAll('.account-comparison-scroll .account-comparison-offers td[data-col]')];
    expect(tableOffers).toHaveLength(4);
    tableOffers.forEach((cell, index) => {
      expect([...cell.querySelectorAll('a')].map((link) => link.textContent)).toEqual([
        ['Online Only Offer: No Monthly Fee for a Year', '+ Get $150'],
        ['Another offer', 'Special Offer'],
        ['+ Get $150'],
        ['Special Offer'],
      ][index]);
      expect([...cell.querySelectorAll('a')].every((link) => (
        link.getAttribute('href') === `/offers/${['a', 'b', 'c', 'd'][index]}`
      ))).toBe(true);
    });
    const firstTableLinks = tableOffers[0].querySelectorAll('a');
    expect(firstTableLinks[0].nextElementSibling.tagName).toBe('BR');
    expect(firstTableLinks[0].nextElementSibling.nextElementSibling).toBe(firstTableLinks[1]);
    inputs.forEach(selectCheckbox);
    block.querySelector('.account-comparison-submit').click();

    const sticky = block.querySelector('.account-comparison-sticky');
    const stickyTable = sticky.querySelector('table');
    const scroll = block.querySelector('.account-comparison-scroll');
    const summaryRow = block.querySelector('.account-comparison-products');
    jest.spyOn(summaryRow, 'getBoundingClientRect').mockReturnValue({ top: -10, height: 100 });
    jest.spyOn(block.querySelector('table'), 'getBoundingClientRect')
      .mockReturnValue({ bottom: 500, width: 760 });
    jest.spyOn(scroll, 'getBoundingClientRect').mockReturnValue({ left: 20, width: 350 });
    scroll.scrollLeft = 25;
    window.dispatchEvent(new Event('scroll'));
    expect(sticky.hidden).toBe(false);
    expect(sticky.style.left).toBe('20px');
    expect(sticky.style.width).toBe('350px');
    expect(stickyTable.style.transform).toBe('translateX(-25px)');
    expect(sticky.querySelector('.account-comparison-products')).not.toBeNull();

    block.querySelector('table').getBoundingClientRect.mockReturnValue({ bottom: 50, width: 760 });
    window.dispatchEvent(new Event('scroll'));
    expect(sticky.hidden).toBe(true);
  });

  test('uses authored chooser descriptions, preserves superscripts, and hides the authoring row', async () => {
    const products = ['A', 'B', 'C', 'D'].map((name) => ({
      name: `Account ${name}`,
      tagline: `Tagline ${name}`,
      productPage: `/accounts/${name.toLowerCase()}`,
      fees: [{ displayValue: '$4' }],
      highlights: [{ text: `Generic highlight ${name}` }],
    }));
    products.forEach((product) => getProduct.mockResolvedValueOnce(product));
    useChequingComparisonPath();
    const block = makeBlock(
      ['', ...products.map((product) => `<a href="/products/${product.name}">${product.name}</a>`)],
      [
        'Chooser description',
        '<p>Unlimited banking transactions and premium banking benefits<sup>40</sup></p>',
        '',
        '',
        '',
      ],
      ['Monthly fee', ...products.map(() => '$4')],
    );

    await decorate(block);

    const options = [...block.querySelectorAll('.account-comparison-option')];
    expect(options[0].querySelector('.account-comparison-option-description').textContent)
      .toBe('Unlimited banking transactions and premium banking benefits40');
    expect(options[0].querySelector('.account-comparison-option-description sup').textContent)
      .toBe('40');
    expect(options.slice(1).map((option) => (
      option.querySelector('.account-comparison-option-description')
    ))).toEqual([null, null, null]);
    expect(block.querySelector('table').textContent).not.toContain('Chooser description');
  });

  test('expands legal reference markers in authored chooser descriptions', async () => {
    const products = ['A', 'B', 'C', 'D'].map((name) => ({
      name: `Account ${name}`,
      productPage: `/accounts/${name.toLowerCase()}`,
      fees: [{ displayValue: '$4' }],
    }));
    products.forEach((product) => getProduct.mockResolvedValueOnce(product));
    useChequingComparisonPath();
    const block = makeBlock(
      ['', ...products.map((product) => `<a href="/products/${product.name}">${product.name}</a>`)],
      [
        'Chooser description',
        '<p>Virements Interac[[unlimited-etransfer]] et débit[[debit-count]]</p>',
        '',
        '',
        '',
      ],
      ['Monthly fee', ...products.map(() => '$4')],
    );

    await decorate(block);

    const description = block.querySelector('.account-comparison-option-description');
    expect(description.textContent).toBe('Virements Interac et débit');
    expect([...description.querySelectorAll('sup a[data-ref]')].map((link) => link.dataset.ref))
      .toEqual(['unlimited-etransfer', 'debit-count']);
    expect(resolveRefLinks).toHaveBeenLastCalledWith(block);
  });
});
