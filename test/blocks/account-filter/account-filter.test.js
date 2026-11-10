import decorate from '../../../blocks/account-filter/account-filter.js';
import decorateComparison from '../../../blocks/account-comparison/account-comparison.js';

jest.mock('../../../utils/placeholders.js', () => ({
  __esModule: true,
  default: jest.fn().mockResolvedValue({}),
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

describe('account-filter decorate — radio structure', () => {
  test('wraps block in a form with class account-filter-form', () => {
    const block = makeBlock(
      ['Account Type', '<p>Basic</p><ul><li>Day to Day Banking</li></ul>'],
    );
    decorate(block);
    const form = block.querySelector('form.account-filter-form');
    expect(form).not.toBeNull();
  });

  test('each row produces a fieldset with a legend', () => {
    const block = makeBlock(
      ['Account Type', '<p>Basic</p><ul><li>Day to Day Banking</li></ul>'],
      ['Eligibility', '<p>Student</p><ul><li>Day to Day Banking</li></ul>'],
    );
    decorate(block);
    const fieldsets = block.querySelectorAll('fieldset');
    expect(fieldsets).toHaveLength(2);
    expect(fieldsets[0].querySelector('legend').textContent).toBe('Account Type');
    expect(fieldsets[1].querySelector('legend').textContent).toBe('Eligibility');
  });

  test('each option cell produces a radio input', () => {
    const block = makeBlock([
      'Account Type',
      '<p>Basic</p><ul><li>Day to Day Banking</li></ul>',
      '<p>Premium</p><ul><li>Signature No Limit</li></ul>',
    ]);
    decorate(block);
    const inputs = block.querySelectorAll('input[type="radio"]');
    expect(inputs).toHaveLength(2);
  });

  test('radio group name is normalised legend text', () => {
    const block = makeBlock([
      'Account  Type',
      '<p>Basic</p><ul><li>Day to Day Banking</li></ul>',
    ]);
    decorate(block);
    const input = block.querySelector('input[type="radio"]');
    // norm collapses whitespace and lowercases
    expect(input.name).toBe('account type');
  });

  test('data-products attribute is JSON array of normalised product names', () => {
    const block = makeBlock([
      'Type',
      '<p>Basic</p><ul><li>Day to Day Banking</li><li>Advantage Banking</li></ul>',
    ]);
    decorate(block);
    const input = block.querySelector('input[type="radio"]');
    const products = JSON.parse(input.dataset.products);
    expect(products).toEqual(['day to day banking', 'advantage banking']);
  });
});

describe('account-filter decorate — change event filters comparison table', () => {
  /**
   * Build a minimal account-comparison table with:
   * - a thead row with a label th + one th per product
   * - a tbody .account-comparison-products row with one td per product
   */
  function makeComparisonTable(productNames) {
    const table = document.createElement('table');

    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const labelTh = document.createElement('th');
    headerRow.append(labelTh);
    productNames.forEach((name) => {
      const th = document.createElement('th');
      th.dataset.col = headerRow.children.length;
      th.textContent = name;
      headerRow.append(th);
    });
    thead.append(headerRow);

    const tbody = document.createElement('tbody');
    const productsRow = document.createElement('tr');
    productsRow.className = 'account-comparison-products';
    productsRow.append(document.createElement('td'));
    productNames.forEach((name) => {
      const td = document.createElement('td');
      td.dataset.col = productsRow.children.length;
      td.textContent = name;
      productsRow.append(td);
    });
    tbody.append(productsRow);

    table.append(thead, tbody);
    return table;
  }

  test('selecting an option adds account-comparison-match to matching account column headers', () => {
    // Build section: filter + comparison table
    const section = document.createElement('div');
    section.className = 'section';

    const filterWrapper = document.createElement('div');
    const filterBlock = makeBlock([
      'Type',
      '<p>Basic</p><ul><li>Day to Day Banking</li></ul>',
      '<p>Premium</p><ul><li>Signature No Limit</li></ul>',
    ]);
    filterWrapper.append(filterBlock);

    const compWrapper = document.createElement('div');
    compWrapper.className = 'account-comparison';
    const table = makeComparisonTable(['Day to Day Banking', 'Signature No Limit']);
    compWrapper.append(table);

    section.append(filterWrapper, compWrapper);
    document.body.append(section);

    decorate(filterBlock);

    const form = filterBlock.querySelector('form');
    const [basicRadio] = form.querySelectorAll('input[type="radio"]');

    basicRadio.click();

    const headerThs = [...table.querySelectorAll('thead th')].slice(1);
    expect(headerThs[0].classList.contains('account-comparison-match')).toBe(true);
    expect(headerThs[1].classList.contains('account-comparison-match')).toBe(false);

    // Cleanup
    section.remove();
  });

  test('clearing the selection removes the match class', () => {
    const section = document.createElement('div');
    section.className = 'section';

    const filterWrapper = document.createElement('div');
    const filterBlock = makeBlock([
      'Type',
      '<p>Basic</p><ul><li>Day to Day Banking</li></ul>',
    ]);
    filterWrapper.append(filterBlock);

    const compWrapper = document.createElement('div');
    compWrapper.className = 'account-comparison';
    const table = makeComparisonTable(['Day to Day Banking']);
    compWrapper.append(table);

    section.append(filterWrapper, compWrapper);
    document.body.append(section);

    decorate(filterBlock);

    const form = filterBlock.querySelector('form');
    const radio = form.querySelector('input[type="radio"]');

    radio.click();

    radio.checked = false;
    radio.dispatchEvent(new Event('change', { bubbles: true }));

    const headerThs = [...table.querySelectorAll('thead th')].slice(1);
    expect(headerThs[0].classList.contains('account-comparison-match')).toBe(false);

    section.remove();
  });
});

describe('account-filter savings recommendations with the comparison decorator', () => {
  const products = [
    'RBC High Interest eSavings',
    'RBC Enhanced Savings',
    'RBC Day to Day Savings',
    'RBC U.S. High Interest eSavings',
  ];
  const option = (text, indices) => `<p>${text}</p><ul>${indices.map((i) => `<li>${products[i]}</li>`).join('')}</ul>`;

  async function makeSavings() {
    const filter = makeBlock(
      ['Type of Currency', option('Canadian', [0, 1, 2]), option('U.S.', [3])],
      ['Number of Monthly ATM/Cash Withdrawals<sup>2</sup>', option('Less Than 2', [0, 3]), option('2 or More', [1, 2])],
      ['Average Monthly Balance', option('$5,000 or less', [0, 2, 3]), option('$5,000 +', [0, 1, 3])],
      ['Number of Accounts That Match Criteria'],
    );
    const comparison = makeBlock(
      ['Account Details', 'High Interest', 'Enhanced Savings', 'Day to Day', 'U.S. Savings'],
      ['', ...products.map((name) => `<h3><a href="/account">${name}</a></h3><p><a class="button" href="/open">Open Account</a></p>`)],
    );
    comparison.className = 'account-comparison';
    const section = document.createElement('div');
    section.className = 'section';
    section.append(filter, comparison);
    document.body.append(section);
    decorate(filter);
    await decorateComparison(comparison);
    return { filter, comparison, inputs: [...filter.querySelectorAll('input')] };
  }

  function expectMatches({ filter, comparison }, indices) {
    expect([...comparison.querySelectorAll('thead .account-comparison-match')].map((cell) => Number(cell.dataset.col)))
      .toEqual(indices.map((i) => i + 1));
    expect(filter.querySelector('.account-filter-count-value').textContent).toBe(String(indices.length));
    expect(comparison.querySelector('thead tr > :first-child').classList.contains('account-comparison-match')).toBe(false);
  }

  afterEach(() => {
    document.body.replaceChildren();
  });

  test('starts with no selection or highlights and a count of all four accounts', async () => {
    const { filter, comparison } = await makeSavings();
    expect(filter.querySelectorAll('input:checked')).toHaveLength(0);
    expect(filter.querySelector('.account-filter-count-value').textContent).toBe('4');
    expect(comparison.querySelectorAll('.account-comparison-match')).toHaveLength(0);
    expect(comparison.querySelector('.account-comparison-products > :first-child').dataset.col).toBeUndefined();
  });

  test.each([
    ['Canadian', 0, [0, 1, 2]],
    ['U.S.', 1, [3]],
    ['Less Than 2', 2, [0, 3]],
    ['2 or More', 3, [1, 2]],
    ['$5,000 or less', 4, [0, 2, 3]],
    ['$5,000 +', 5, [0, 1, 3]],
  ])('%s highlights the exact matching columns after the table decorates', async (label, index, matches) => {
    const savings = await makeSavings();
    savings.inputs[index].click();
    expectMatches(savings, matches);
  });

  test('Canadian plus Less Than 2 highlights High Interest, not Enhanced (defect 30)', async () => {
    const savings = await makeSavings();
    savings.inputs[0].click();
    savings.inputs[2].click();
    expectMatches(savings, [0]);
  });

  test.each([0, 2, 4])('replaces the choice in section starting at option %i (defect 31)', async (index) => {
    const savings = await makeSavings();
    const first = savings.inputs[index];
    const second = savings.inputs[index + 1];
    first.click();
    second.click();
    expect(first.checked).toBe(false);
    expect(second.checked).toBe(true);
    expect(savings.filter.querySelectorAll('input:checked')).toHaveLength(1);
    first.click();
    first.click();
    expect(first.checked).toBe(true);
    expect(second.checked).toBe(false);
  });

  test('keeps choices in other sections while switching balance', async () => {
    const savings = await makeSavings();
    [0, 3, 4].forEach((i) => savings.inputs[i].click());
    expectMatches(savings, [2]);
    savings.inputs[5].click();
    expectMatches(savings, [1]);
    expect(savings.inputs.filter((input) => input.checked)).toEqual([
      savings.inputs[0], savings.inputs[3], savings.inputs[5],
    ]);
  });

  test('preserves intersection rules rather than giving U.S. currency precedence', async () => {
    const savings = await makeSavings();
    savings.inputs[1].click();
    savings.inputs[3].click();
    expectMatches(savings, []);
  });

  test('uses column identities rather than product cell positions', async () => {
    const savings = await makeSavings();
    const row = savings.comparison.querySelector('.account-comparison-products');
    row.append(row.querySelector('[data-col="1"]'));
    savings.inputs[0].click();
    expectMatches(savings, [0, 1, 2]);
  });

  test('keeps separate forms and their comparison tables independent', async () => {
    const first = await makeSavings();
    const second = await makeSavings();
    first.inputs[0].click();
    second.inputs[1].click();
    expect(first.inputs[0].checked).toBe(true);
    expect(second.inputs[1].checked).toBe(true);
    expectMatches(first, [0, 1, 2]);
    expectMatches(second, [3]);
  });
});
