import decorate from '../../../blocks/table/table.js';

function buildBlock(rows) {
  const block = document.createElement('div');
  rows.forEach((cells) => {
    const row = document.createElement('div');
    cells.forEach((text) => {
      const cell = document.createElement('div');
      cell.textContent = text;
      row.append(cell);
    });
    block.append(row);
  });
  return block;
}

function buildRowHeaderBlock(rows, classes = ['no-header']) {
  const section = document.createElement('div');
  section.className = 'section';
  section.innerHTML = '<div><h2 id="account-features">Account features</h2></div>';
  const block = buildBlock(rows);
  block.classList.add('table', 'block', 'row-headers', ...classes);
  section.append(block);
  return block;
}

describe('decorate', () => {
  test('opted-in feature tables expose row headers and use their authored section heading', async () => {
    const block = buildRowHeaderBlock([['Currency', 'Canadian'], ['Transfers', 'Free']]);
    block.children[1].firstElementChild.innerHTML = '<p>Transfers<sup><a href="#legal-3">3</a></sup></p>';
    block.firstElementChild.firstElementChild.setAttribute('data-align', 'right');
    await decorate(block);
    const table = block.querySelector('table');
    expect(table.getAttribute('aria-labelledby')).toBe('account-features');
    expect(table.querySelector('thead')).toBeNull();
    expect([...table.rows].map((row) => [...row.cells].map((cell) => cell.tagName)))
      .toEqual([['TH', 'TD'], ['TH', 'TD']]);
    table.querySelectorAll('th').forEach((cell) => expect(cell.getAttribute('scope')).toBe('row'));
    expect(table.rows[0].cells[0].style.textAlign).toBe('right');
    expect(table.querySelector('th a').getAttribute('href')).toBe('#legal-3');
    expect(table.rows[1].cells[1].textContent).toBe('Free');
  });

  test('row headers can coexist with column headers and stacked value labels', async () => {
    const block = buildRowHeaderBlock([['Feature', 'Account'], ['Currency', 'Canadian']], ['stack']);
    await decorate(block);
    expect(block.querySelectorAll('thead th[scope="col"]')).toHaveLength(2);
    expect(block.querySelector('tbody th').getAttribute('scope')).toBe('row');
    expect(block.querySelector('tbody td').dataset.label).toBe('Account');
    expect(block.querySelector('tbody th').dataset.label).toBeUndefined();
  });

  test.each([{ row: ['', 'Canadian'] }, { row: ['Currency'] }])('does not invent headers for incomplete rows: %j', async ({ row }) => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const block = buildRowHeaderBlock([row]);
      await decorate(block);
      expect(block.querySelector('th')).toBeNull();
      expect(warn).toHaveBeenCalledWith(
        'Row-header table row needs a text label and a value cell',
        expect.any(HTMLElement),
      );
    } finally { warn.mockRestore(); }
  });

  test('names multiple tables from their own preceding headings without using other block headings', async () => {
    const first = buildRowHeaderBlock([['Currency', 'Canadian']]);
    const section = first.parentElement;
    const second = buildBlock([['Transfers', 'Free']]);
    second.classList.add('table', 'block', 'no-header', 'row-headers');
    const title = document.createElement('div');
    title.innerHTML = '<h2 id="fees">Fees</h2><div class="block"><h3 id="unrelated">Other block</h3></div>';
    section.append(title, second);
    await decorate(first);
    await decorate(second);
    expect(first.querySelector('table').getAttribute('aria-labelledby')).toBe('account-features');
    expect(second.querySelector('table').getAttribute('aria-labelledby')).toBe('fees');
  });

  test.each(['missing', 'unnamed', 'empty'])('does not guess a table name when the section heading is %s', async (state) => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const block = buildRowHeaderBlock([['Currency', 'Canadian']]);
      const heading = block.parentElement.querySelector('h2');
      if (state === 'missing') heading.remove();
      if (state === 'unnamed') heading.removeAttribute('id');
      if (state === 'empty') heading.textContent = '';
      await decorate(block);
      expect(block.querySelector('table').hasAttribute('aria-labelledby')).toBe(false);
      expect(block.querySelector('th[scope="row"]')).not.toBeNull();
      expect(warn).toHaveBeenCalledWith(
        'Row-header table needs a preceding named heading in its section',
        block,
      );
    } finally { warn.mockRestore(); }
  });

  test('does not name a table from a different section or a later heading', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const wrapper = document.createElement('main');
      wrapper.innerHTML = '<div class="section"><h2 id="previous">Previous section</h2></div>';
      const block = buildRowHeaderBlock([['Currency', 'Canadian']]);
      const section = block.parentElement;
      section.querySelector('h2').remove();
      section.insertAdjacentHTML('beforeend', '<h2 id="later">Later heading</h2>');
      wrapper.append(section);
      await decorate(block);
      expect(block.querySelector('table').hasAttribute('aria-labelledby')).toBe(false);
      expect(warn).toHaveBeenCalledTimes(1);
    } finally { warn.mockRestore(); }
  });

  test('wraps content in a <table> element', async () => {
    const block = buildBlock([['H1', 'H2'], ['A', 'B'], ['C', 'D']]);
    await decorate(block);
    expect(block.querySelector('table')).not.toBeNull();
  });

  test('first row cells become <th scope="col">', async () => {
    const block = buildBlock([['Header 1', 'Header 2'], ['A', 'B'], ['C', 'D']]);
    await decorate(block);
    const ths = block.querySelectorAll('th');
    expect(ths).toHaveLength(2);
    ths.forEach((th) => expect(th.getAttribute('scope')).toBe('col'));
  });

  test('subsequent row cells become <td>', async () => {
    const block = buildBlock([['H1', 'H2'], ['Row1A', 'Row1B'], ['Row2A', 'Row2B']]);
    await decorate(block);
    const tds = block.querySelectorAll('td');
    expect(tds).toHaveLength(4);
  });

  test('header row goes into <thead>, data rows go into <tbody>', async () => {
    const block = buildBlock([['H1', 'H2'], ['A', 'B']]);
    await decorate(block);
    expect(block.querySelector('thead tr th')).not.toBeNull();
    expect(block.querySelector('tbody tr td')).not.toBeNull();
  });

  test('no-header class puts all rows as <td> in <tbody>', async () => {
    const block = buildBlock([['A', 'B'], ['C', 'D']]);
    block.classList.add('no-header');
    await decorate(block);
    expect(block.querySelector('thead')).toBeNull();
    const tds = block.querySelectorAll('td');
    expect(tds).toHaveLength(4);
  });

  test.each(['', ' \n '])('an empty native-table corner is a data cell, not an unnamed header: %j', async (corner) => {
    const block = buildBlock([[corner, '0-1 products', '2 products'], ['Avion points', '150', '300']]);
    await decorate(block);
    const [first, ...headers] = block.querySelector('thead tr').cells;
    expect(first.tagName).toBe('TD');
    expect(first.hasAttribute('scope')).toBe(false);
    expect(first.textContent).toBe(corner);
    expect(headers.map((cell) => cell.tagName)).toEqual(['TH', 'TH']);
    headers.forEach((cell) => expect(cell.getAttribute('scope')).toBe('col'));
  });

  test('does not discard a non-text header name or legal reference', async () => {
    const block = buildBlock([['', 'Account'], ['Points', '150']]);
    block.firstElementChild.firstElementChild.innerHTML = '<img src="/benefits.svg" alt="Benefits"><sup><a href="#legal-1">1</a></sup>';
    await decorate(block);
    const first = block.querySelector('thead tr').cells[0];
    expect(first.tagName).toBe('TH');
    expect(first.querySelector('img').alt).toBe('Benefits');
    expect(first.querySelector('a').getAttribute('href')).toBe('#legal-1');
  });

  test('does not change empty non-corner header cells', async () => {
    const block = buildBlock([['Benefit', ''], ['Points', '150']]);
    await decorate(block);
    expect([...block.querySelector('thead tr').cells].map((cell) => cell.tagName))
      .toEqual(['TH', 'TH']);
  });

  test('stacked table labels stay aligned when the corner is a data cell', async () => {
    const block = buildBlock([['', '0-1 products', '2 products'], ['Points', '150', '300']]);
    block.classList.add('stack');
    await decorate(block);
    const [label, first, second] = block.querySelector('tbody tr').cells;
    expect(label.dataset.label).toBeUndefined();
    expect(first.dataset.label).toBe('0-1 products');
    expect(second.dataset.label).toBe('2 products');
  });

  test('no-header feature tables keep all empty and populated cells as data cells', async () => {
    const block = buildBlock([['', 'Account'], ['Points', '150']]);
    block.classList.add('no-header', 'stack');
    await decorate(block);
    expect(block.querySelector('thead, th')).toBeNull();
    expect(block.querySelectorAll('td')).toHaveLength(4);
    expect(block.querySelector('[data-label]')).toBeNull();
  });

  test('an empty stacked table does not require a header row', async () => {
    const block = buildBlock([]);
    block.classList.add('stack');
    await decorate(block);
    expect(block.querySelectorAll('tr')).toHaveLength(0);
  });
});
