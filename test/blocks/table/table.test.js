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

describe('decorate', () => {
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

  test('column-stack positions each comparison column as a mobile section', async () => {
    const block = buildBlock([
      ['', 'Goal', 'Advantage', 'Limitation'],
      ['Basic', 'Save', 'Easy', 'Low'],
      ['Joint', 'Share', 'Two people', 'Limited control'],
    ]);
    block.classList.add('column-stack');

    await decorate(block);

    const table = block.querySelector('table');
    const headers = [...table.querySelector('thead tr').cells];
    const rows = [...table.querySelectorAll('tbody tr')];
    expect(table.classList.contains('column-stack-ready')).toBe(true);
    expect(headers.slice(1).map((cell) => cell.style.gridRowStart)).toEqual(['1', '4', '7']);
    expect(rows[0].cells[1].dataset.account).toBe('Basic');
    expect(rows[0].cells[1].style.gridRowStart).toBe('2');
    expect(rows[0].cells[1].dataset.sectionEnd).toBeUndefined();
    expect(rows[0].cells[2].style.gridRowStart).toBe('5');
    expect(rows[1].cells[3].style.gridRowStart).toBe('9');
    expect([...rows[1].cells].slice(1).map((cell) => cell.dataset.sectionEnd))
      .toEqual(['true', 'true', 'true']);
  });

  test('column-stack leaves tables without an empty corner in their original layout', async () => {
    const block = buildBlock([
      ['Account', 'Goal'],
      ['Basic', 'Save'],
    ]);
    block.classList.add('column-stack');

    await decorate(block);

    const table = block.querySelector('table');
    expect(table.classList.contains('column-stack-ready')).toBe(false);
    expect(table.rows[0].cells[0].textContent).toBe('Account');
    expect(table.rows[1].cells[0].textContent).toBe('Basic');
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
