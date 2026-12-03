import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import decorate from '../../../blocks/columns/columns.js';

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

describe('columns inline-link styles', () => {
  const css = readFileSync(resolve(__dirname, '../../../blocks/columns/columns.css'), 'utf8');

  test.each([
    ['<li>Access to <a href="/advisor">MyAdvisor</a></li>', true],
    ['<li><strong>Set up <a href="/save">Save Matic</a> to save</strong></li>', true],
    ['<li>Un <a href="/save" data-external>Plan Épargne-MATIQUE<svg></svg></a></li>', true],
    ['<li><a href="/apply" class="button">Apply</a></li>', false],
    ['<li>Interest<sup><a href="#legal-1" class="footnote">1</a></sup></li>', false],
    ['<li><a href="/more" class="link">Learn more</a></li>', false],
    ['<li><span>Not a link</span></li>', false],
  ])('underlines checklist copy without changing controls: %s', (html, underlined) => {
    const rule = css.match(/([^{}]+)\{\s*text-decoration:\s*underline;\s*\}/);
    expect(rule).not.toBeNull();
    const block = document.createElement('div');
    block.className = 'columns checklist';
    block.innerHTML = `<ul>${html}</ul>`;
    expect(block.querySelectorAll(rule[1].trim()).length > 0).toBe(underlined);
    block.classList.remove('checklist');
    expect(block.querySelectorAll(rule[1].trim())).toHaveLength(0);
    block.className = 'cards checklist';
    expect(block.querySelectorAll(rule[1].trim())).toHaveLength(0);
  });

  test.each([
    ['<p>Questions? See our <a href="#multiproduct-rebate">FAQs</a>.</p>', true],
    ['<p>Consultez notre <a href="#multiproduct-rebate" title="FAQ">FAQ</a>.</p>', true],
    ['<p><strong>See our <a href="/details">details</a>.</strong></p>', true],
    ['<p><a href="/apply" class="button">Apply</a></p>', false],
    ['<p class="button-wrapper"><a href="/apply">Apply</a></p>', false],
    ['<p>Terms<sup><a href="#legal-1" class="footnote">1</a></sup></p>', false],
    ['<p><a href="/more" class="link">Learn more</a></p>', false],
    ['<h2>Read <a href="/more">more</a></h2>', false],
    ['<p>Not a link</p>', false],
  ])('underlines paragraph copy without changing controls: %s', (html, underlined) => {
    const rule = css.match(/([^{}]+)\{\s*text-decoration:\s*underline;\s*\}/);
    expect(rule).not.toBeNull();
    const block = document.createElement('div');
    block.className = 'columns shadow';
    block.innerHTML = html;
    expect(block.querySelectorAll(rule[1].trim()).length > 0).toBe(underlined);
    block.className = 'cards shadow';
    expect(block.querySelectorAll(rule[1].trim())).toHaveLength(0);
  });
});

describe('checklist item titles', () => {
  test.each(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])('turns an authored %s into a non-heading title with the same size class', (tag) => {
    const block = makeBlock([`
      <h2>Column heading</h2>
      <ul><li>
        <${tag} id="feature-anchor" role="heading" aria-level="${tag.slice(1)}">Feature <em>title</em><sup><a href="#legal-8">8</a></sup></${tag}>
        <p>Description</p><div><h4>Nested heading</h4></div>
      </li></ul>
    `], ['checklist']);
    const heading = block.querySelector(`li > ${tag}`);
    const children = [...heading.childNodes];
    const intro = block.querySelector('h2');
    const nested = block.querySelector('li > div > h4');
    const legal = heading.querySelector('sup a');

    decorate(block);

    const title = block.querySelector('li > .columns-checklist-title');
    expect(title.tagName).toBe('SPAN');
    expect(title.classList.contains(tag)).toBe(true);
    expect(title.id).toBe('feature-anchor');
    expect([...title.childNodes]).toEqual(children);
    expect(title.querySelector('sup a')).toBe(legal);
    expect(legal.getAttribute('href')).toBe('#legal-8');
    expect(title.hasAttribute('role')).toBe(false);
    expect(title.hasAttribute('aria-level')).toBe(false);
    expect(block.querySelector(`li > ${tag}`)).toBeNull();
    expect(block.contains(intro)).toBe(true);
    expect(block.contains(nested)).toBe(true);
    expect(block.querySelector('li > p').textContent).toBe('Description');
  });

  test.each([
    ['default', []],
    ['shadow', ['shadow']],
    ['list-row', ['list-row']],
    ['numbered', ['numbered']],
  ])('leaves headings in non-checklist Columns unchanged: %s', (_, variants) => {
    const block = makeBlock(['<ul><li><h5>Feature</h5></li></ul>'], variants);
    const heading = block.querySelector('h5');
    decorate(block);
    expect(block.querySelector('h5')).toBe(heading);
    expect(block.querySelector('.columns-checklist-title')).toBeNull();
  });

  test('supports combined checklist variants without duplicating decorated titles', () => {
    const block = makeBlock(['<ul><li><h5>Feature</h5></li></ul>', '<p>Copy</p>'], ['checklist', 'shadow', '70-30']);
    decorate(block);
    const title = block.querySelector('.columns-checklist-title');
    decorate(block);
    expect(block.querySelectorAll('.columns-checklist-title')).toHaveLength(1);
    expect(block.querySelector('.columns-checklist-title')).toBe(title);
    expect(block.style.getPropertyValue('--columns-ratio')).toBe('70fr 30fr');
  });

  test('does not convert titles belonging to nested blocks', () => {
    const block = makeBlock([`
      <ul><li><h5>Own feature</h5></li></ul>
      <div class="cards block"><ul><li><h3>Card title</h3></li></ul></div>
      <div class="columns block"><div><div><ul><li><h4>Other columns title</h4></li></ul></div></div></div>
    `], ['checklist']);
    const cardsHeading = block.querySelector('.cards h3');
    const columnsHeading = block.querySelector('.columns h4');
    decorate(block);
    expect(block.querySelectorAll('.columns-checklist-title')).toHaveLength(1);
    expect(block.querySelector('.cards h3')).toBe(cardsHeading);
    expect(block.querySelector('.columns h4')).toBe(columnsHeading);
  });

  test('handles plain items, empty titles and missing titles without adding copy', () => {
    const block = makeBlock(['<ul><li>Plain item</li><li><h5></h5></li><li><p>Description only</p></li></ul>'], ['checklist']);
    const text = block.textContent;
    decorate(block);
    expect(block.querySelectorAll('.columns-checklist-title')).toHaveLength(1);
    expect(block.querySelector('.columns-checklist-title').textContent).toBe('');
    expect(block.textContent).toBe(text);
  });
});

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

describe('mobile-app', () => {
  test.each(['4.7', '4,7'])('groups authored rating %s without replacing its disclaimer', (score) => {
    const block = makeBlock(['<img src="/phones.png" alt="">', `
      <h2>Mobile app</h2>
      <p><picture><img src="/app.png" alt=""></picture></p>
      <p><strong>${score}</strong> <picture><img src="/stars.png" alt=""></picture>
      <br>stars out of 5<sup><a href="#rating">33</a></sup></p>
      <p>App description</p>
      <p><strong>Download now</strong></p>
      <p><a href="/apple"><picture><img src="/apple.png" alt="Apple"></picture></a></p>
      <p></p>
      <p><a href="/google"><img src="/google.png" alt="Google"></a></p>
      <p>Text RBC</p>
    `], ['mobile-app']);
    const disclaimer = block.querySelector('sup');
    decorate(block);
    const summary = block.querySelector('.columns-app-summary');
    expect(summary.querySelector('.columns-app-icon img').getAttribute('src')).toBe('/app.png');
    expect(summary.querySelector('.columns-app-rating > strong').textContent).toBe(score);
    expect(summary.querySelector('.columns-app-rating-detail sup')).toBe(disclaimer);
    expect(summary.textContent).toContain('App description');
    expect(summary.textContent).not.toContain('Download now');
    expect(block.querySelector('p:has(a[href="/apple"])').querySelectorAll('a')).toHaveLength(2);
    expect(block.querySelector(':scope > div > div:last-child > p:last-child').textContent)
      .toBe('Text RBC');
    block.remove();
  });

  test.each([
    ['4.7/5', '<sup><a href="#rating">25</a></sup>'],
    ['4,7/5', ' <sup><a href="#rating">25</a></sup>'],
  ])('keeps an unbolded marker after the score %s with the score', (score, sup) => {
    const block = makeBlock(['', `
      <h2>Mobile app</h2>
      <p><picture><img src="/stars.png" alt=""></picture><strong>${score}</strong>${sup}<br>207.6K Ratings</p>
    `], ['mobile-app']);
    const marker = block.querySelector('sup');
    decorate(block);
    expect(block.querySelector('.columns-app-rating-score > sup')).toBe(marker);
    expect(block.querySelector('strong sup')).toBeNull();
    expect(block.querySelector('.columns-app-rating-detail sup')).toBeNull();
    expect(block.querySelector('.columns-app-rating-detail').textContent).toContain('207.6K Ratings');
    block.remove();
  });

  test('allows a missing app icon or description', () => {
    const block = makeBlock(['', `
      <h2>Mobile app</h2>
      <p><strong>4.7</strong> <img src="/stars.png" alt=""><br>stars out of 5</p>
      <p><strong>Download now</strong></p>
    `], ['mobile-app']);
    decorate(block);
    expect(block.querySelector('.columns-app-icon')).toBeNull();
    expect(block.querySelector('.columns-app-summary').textContent).not.toContain('Download now');
    expect(block.querySelector('.columns-app-rating')).not.toBeNull();
  });

  test.each([[[]], [['mobile-app']]])('leaves plain rating copy intact for classes %j', (classes) => {
    const block = makeBlock(['', '<h2>App</h2><p>4.7 stars out of 5</p>'], classes);
    decorate(block);
    expect(block.querySelector('.columns-app-summary')).toBeNull();
    expect(block.textContent).toContain('4.7 stars out of 5');
  });

  test('does not group a rating in standard columns', () => {
    const block = makeBlock(['', '<p><strong>4.7</strong> <img src="/stars.png" alt=""></p>']);
    decorate(block);
    expect(block.querySelector('.columns-app-summary')).toBeNull();
  });

  test('keeps logo grouping working while a fragment is detached', () => {
    const block = makeBlock([
      '<p><img src="/first.png" alt="First"></p><p></p><p><img src="/second.png" alt="Second"></p>',
      '<p>Copy</p>',
    ], ['logos']);
    decorate(block);
    expect(block.querySelector(':scope > div > div:first-child').children).toHaveLength(1);
    expect(block.querySelector('p').querySelectorAll('img')).toHaveLength(2);
  });
});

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

describe('columns (steps)', () => {
  test('boxes each step, turns its opening label into a pill and joins the boxes', () => {
    const block = makeBlock([
      '<p><em><u>Get $500</u></em></p><h3>Step 1:</h3><p>Open an account</p>',
      '<p><u>Get $100</u></p><p>Keep it open for 13 months</p>',
    ], ['steps']);
    decorate(block);
    const steps = [...block.querySelectorAll('.columns-step')];
    expect(steps).toHaveLength(2);
    expect(steps.map((s) => s.querySelector('.columns-step-label')?.textContent)).toEqual(['Get $500', 'Get $100']);
    expect(steps[1].querySelector('.columns-step-label').classList.contains('label-promo')).toBe(true);
    expect(block.querySelector('.offer-box')).toBeNull();
    const join = block.querySelectorAll('.columns-step-join');
    expect(join).toHaveLength(1);
    expect(join[0].previousElementSibling).toBe(steps[0]);
    expect(block.style.getPropertyValue('--columns-ratio')).toBe('minmax(0, 1fr) auto minmax(0, 1fr)');
  });

  test('leaves a step without an opening label unlabelled', () => {
    const block = makeBlock(['<h3>Step 1:</h3><p>Open an account</p>'], ['steps']);
    decorate(block);
    expect(block.querySelector('.columns-step-label')).toBeNull();
    expect(block.querySelector('.columns-step-join')).toBeNull();
  });
});
