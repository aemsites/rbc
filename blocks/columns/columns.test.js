import decorate from './columns.js';

// columns.js uses IntersectionObserver for the slide-in feature
let ioCallback;

beforeAll(() => {
  global.IntersectionObserver = class {
    constructor(cb) {
      ioCallback = cb;
      this.disconnect = jest.fn();
    }

    observe() {}

    disconnect() {}
  };
});

afterEach(() => {
  ioCallback = undefined;
});

// ── helpers ────────────────────────────────────────────────────────────────

/**
 * Build a columns block with n columns.
 * @param {string[]} cellsHtml  innerHTML for each cell in the first row
 * @param {string[]} extraClasses  extra classes to add to the block
 */
function makeBlock(cellsHtml, extraClasses = []) {
  const block = document.createElement('div');
  block.classList.add('columns', ...extraClasses);
  const row = document.createElement('div');
  cellsHtml.forEach((html) => {
    const col = document.createElement('div');
    col.innerHTML = html;
    row.append(col);
  });
  block.append(row);
  return block;
}

/**
 * Add more rows to an existing block.
 */
function addRow(block, cellsHtml) {
  const row = document.createElement('div');
  cellsHtml.forEach((html) => {
    const col = document.createElement('div');
    col.innerHTML = html;
    row.append(col);
  });
  block.append(row);
}

// ── column count classes ───────────────────────────────────────────────────

describe('decorate', () => {
  test('adds columns-2-cols class for a 2-column block', () => {
    const block = makeBlock(['<p>Column 1 content</p>', '<p>Column 2 content</p>']);
    decorate(block);
    expect(block.classList.contains('columns-2-cols')).toBe(true);
  });

  test('adds columns-3-cols class for a 3-column block', () => {
    const block = makeBlock(['<p>A</p>', '<p>B</p>', '<p>C</p>']);
    decorate(block);
    expect(block.classList.contains('columns-3-cols')).toBe(true);
  });

  test('sets --columns-count CSS custom property', () => {
    const block = makeBlock(['<p>A</p>', '<p>B</p>']);
    decorate(block);
    expect(block.style.getPropertyValue('--columns-count')).toBe('2');
  });

  // ── image columns ──────────────────────────────────────────────────────

  test('adds columns-img-col class to image-only columns', () => {
    const block = document.createElement('div');
    const row = document.createElement('div');
    const imgCol = document.createElement('div');
    imgCol.append(document.createElement('picture'));
    const textCol = document.createElement('div');
    textCol.innerHTML = '<p>Text</p>';
    row.append(imgCol, textCol);
    block.append(row);

    decorate(block);

    expect(imgCol.classList.contains('columns-img-col')).toBe(true);
    expect(textCol.classList.contains('columns-img-col')).toBe(false);
  });

  test('does not add columns-img-col when image column has multiple children', () => {
    const block = document.createElement('div');
    const row = document.createElement('div');
    const imgCol = document.createElement('div');
    imgCol.innerHTML = '<picture></picture><p>Caption</p>';
    row.append(imgCol);
    block.append(row);

    decorate(block);

    expect(imgCol.classList.contains('columns-img-col')).toBe(false);
  });

  test('adds columns-img-col class to img-only columns (not just picture)', () => {
    const block = document.createElement('div');
    const row = document.createElement('div');
    const imgCol = document.createElement('div');
    imgCol.append(document.createElement('img'));
    const textCol = document.createElement('div');
    textCol.innerHTML = '<p>Text</p>';
    row.append(imgCol, textCol);
    block.append(row);

    decorate(block);

    expect(imgCol.classList.contains('columns-img-col')).toBe(true);
  });

  test('adds columns-3-cols class for a 3-column block', () => {
    const block = document.createElement('div');
    const row = document.createElement('div');
    ['A', 'B', 'C'].forEach((label) => {
      const col = document.createElement('div');
      col.innerHTML = `<p>${label}</p>`;
      row.append(col);
    });
    block.append(row);

    decorate(block);

    expect(block.classList.contains('columns-3-cols')).toBe(true);
  });

  // ── width ratio ────────────────────────────────────────────────────────

  test('ratio class matching column count sets --columns-ratio property', () => {
    const block = makeBlock(['<p>A</p>', '<p>B</p>'], ['70-30']);
    decorate(block);
    expect(block.style.getPropertyValue('--columns-ratio')).toBe('70fr 30fr');
  });

  test('ratio class with mismatched column count is ignored', () => {
    // 3-part ratio but only 2 columns
    const block = makeBlock(['<p>A</p>', '<p>B</p>'], ['60-30-10']);
    decorate(block);
    expect(block.style.getPropertyValue('--columns-ratio')).toBe('');
  });

  test('ratio class with correct 3-column count sets 3-part ratio', () => {
    const block = makeBlock(['<p>A</p>', '<p>B</p>', '<p>C</p>'], ['60-20-20']);
    decorate(block);
    expect(block.style.getPropertyValue('--columns-ratio')).toBe('60fr 20fr 20fr');
  });

  // ── icon paragraphs ────────────────────────────────────────────────────

  test('icon-only paragraph gets columns-icon class', () => {
    const block = makeBlock(['<p class="x"><span class="icon icon-check"></span></p>', '<p>Text</p>']);
    decorate(block);
    const iconP = block.querySelector('p:has(> .icon)');
    expect(iconP.classList.contains('columns-icon')).toBe(true);
  });

  test('paragraph with icon and other text does not get columns-icon', () => {
    const block = makeBlock(['<p><span class="icon icon-check"></span> Some text</p>']);
    decorate(block);
    const iconP = block.querySelector('p');
    expect(iconP.classList.contains('columns-icon')).toBe(false);
  });

  // ── label kinds ────────────────────────────────────────────────────────

  test('plain label (u-wrapped) above a heading gets label and label-plain classes', () => {
    const block = makeBlock(['<p><u>Plain Label</u></p><h2>Heading</h2>']);
    decorate(block);
    const label = block.querySelector('p');
    expect(label.classList.contains('label')).toBe(true);
    expect(label.classList.contains('label-plain')).toBe(true);
  });

  test('tag label (u+strong wrapped) above a heading gets label-tag class', () => {
    const block = makeBlock(['<p><u><strong>Tag</strong></u></p><h3>Sub-heading</h3>']);
    decorate(block);
    const label = block.querySelector('p');
    expect(label.classList.contains('label-tag')).toBe(true);
  });

  test('label above a link-only line gets label class', () => {
    const block = makeBlock([
      '<p><u>Label</u></p><p><a href="#">Link text</a></p>',
    ]);
    decorate(block);
    const label = block.querySelector('p:first-child');
    expect(label.classList.contains('label')).toBe(true);
  });

  test('promo label (u+em wrapped) followed by content creates offer-box', () => {
    const block = makeBlock([
      '<p><u><em>Promo</em></u></p><p>Offer description</p>',
    ]);
    decorate(block);
    expect(block.querySelector('.offer-box')).not.toBeNull();
    expect(block.querySelector('.offer-label')).not.toBeNull();
  });

  test('promo label is not converted to offer-box when next sibling is .button-wrapper', () => {
    const block = makeBlock([
      '<p><u><em>Promo</em></u></p><p class="button-wrapper"><a href="#">CTA</a></p>',
    ]);
    decorate(block);
    expect(block.querySelector('.offer-box')).toBeNull();
  });

  test('offer-box collects siblings until a heading or button-wrapper', () => {
    const block = makeBlock([
      '<p><u><em>Promo</em></u></p><p>Line 1</p><p>Line 2</p><p class="button-wrapper"><a href="#">CTA</a></p>',
    ]);
    decorate(block);
    const box = block.querySelector('.offer-box');
    expect(box).not.toBeNull();
    // The offer-box should contain the promo label and body lines
    expect(box.querySelectorAll('p').length).toBeGreaterThan(0);
  });

  test('paragraph without u element returns null kind and is skipped', () => {
    const block = makeBlock(['<p>Just a plain paragraph</p><h2>Heading</h2>']);
    decorate(block);
    const p = block.querySelector('p');
    expect(p.classList.contains('label')).toBe(false);
  });

  // ── slide-in ───────────────────────────────────────────────────────────

  test('slide-in class: adds slide-in-ready class immediately', () => {
    const block = makeBlock(['<p>Content</p>'], ['slide-in']);
    decorate(block);
    expect(block.classList.contains('slide-in-ready')).toBe(true);
  });

  test('slide-in class: IntersectionObserver is created', () => {
    const block = makeBlock(['<p>Content</p>'], ['slide-in']);
    decorate(block);
    expect(ioCallback).toBeDefined();
  });

  test('slide-in: adds in-view class when element becomes visible', () => {
    const block = makeBlock(['<p>Content</p>'], ['slide-in']);
    decorate(block);
    const disconnectSpy = jest.fn();
    const fakeObserver = { disconnect: disconnectSpy };
    ioCallback([{ isIntersecting: true }], fakeObserver);
    expect(block.classList.contains('in-view')).toBe(true);
    expect(disconnectSpy).toHaveBeenCalled();
  });

  test('slide-in: does not add in-view when not intersecting', () => {
    const block = makeBlock(['<p>Content</p>'], ['slide-in']);
    decorate(block);
    const fakeObserver = { disconnect: jest.fn() };
    ioCallback([{ isIntersecting: false }], fakeObserver);
    expect(block.classList.contains('in-view')).toBe(false);
  });

  test('no slide-in class: slide-in-ready is not added', () => {
    const block = makeBlock(['<p>Content</p>']);
    decorate(block);
    expect(block.classList.contains('slide-in-ready')).toBe(false);
  });

  // ── multiple rows ──────────────────────────────────────────────────────

  test('processes image columns in all rows, not just the first', () => {
    const block = makeBlock(['<p>Row 1 text</p>', '<p>Row 1 text</p>']);
    addRow(block, ['<picture></picture>', '<p>Row 2 text</p>']);
    decorate(block);
    const rows = block.querySelectorAll(':scope > div');
    const imgCol = rows[1].firstElementChild;
    expect(imgCol.classList.contains('columns-img-col')).toBe(true);
  });
});
