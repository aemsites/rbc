import decorate from '../../../blocks/accordion/accordion.js';
import linkFootnotes from '../../../utils/footnotes.js';
import fetchLocalPlaceholders from '../../../utils/placeholders.js';

jest.mock('../../../utils/placeholders.js');

beforeEach(() => {
  fetchLocalPlaceholders.mockResolvedValue({ legalDisclaimers: 'View Legal Disclaimers' });
});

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

describe('accordion decorate — basic item structure', () => {
  let originalScrollIntoView;

  beforeEach(() => {
    originalScrollIntoView = Element.prototype.scrollIntoView;
  });

  afterEach(() => {
    if (originalScrollIntoView) Element.prototype.scrollIntoView = originalScrollIntoView;
    else delete Element.prototype.scrollIntoView;
  });

  test('converts 2-cell rows into details/summary/body elements', async () => {
    const block = makeBlock(['Question 1', 'Answer 1'], ['Question 2', 'Answer 2']);
    await decorate(block);

    const items = block.querySelectorAll('.accordion-item');
    expect(items).toHaveLength(2);

    const first = items[0];
    expect(first.tagName).toBe('DETAILS');
    expect(first.querySelector('summary.accordion-item-label')).not.toBeNull();
    expect(first.querySelector('summary.accordion-item-label').textContent).toBe('Question 1');
    expect(first.querySelector('.accordion-item-body')).not.toBeNull();
  });

  test('accordion-item-body gets content from the second cell', async () => {
    const block = makeBlock(['Q', '<p>Body text</p>']);
    await decorate(block);

    const body = block.querySelector('.accordion-item-body');
    expect(body.querySelector('p').textContent).toBe('Body text');
  });

  test('keeps the legal link in the visible title and outside the summary', async () => {
    const block = makeBlock([
      '<p>Monthly fee<sup><a class="footnote" href="#legal-1">1</a></sup> rebates?</p>',
      '<p>One fee<sup><a class="footnote" href="#legal-1">1</a></sup> rebate per account.</p>',
    ]);
    await decorate(block);

    const summary = block.querySelector('summary');
    expect(summary.textContent).toBe('Monthly fee1 rebates?');
    expect(summary.querySelector('sup').textContent).toBe('1');
    expect(summary.querySelector('a')).toBeNull();
    expect(summary.getAttribute('aria-label')).toBe('Monthly fee1 rebates?');
    expect(block.querySelectorAll('.accordion-item-title p sup a[href="#legal-1"]')).toHaveLength(1);
    expect(block.querySelector('.accordion-item-title').textContent).toBe('Monthly fee1 rebates?');
    expect(block.querySelectorAll('.accordion-item-body a[href="#legal-1"]')).toHaveLength(1);
    expect(block.querySelector('.accordion-item-body > p').textContent).toBe('One fee1 rebate per account.');
  });

  test('keeps inline title legal links separate from the disclosure and preserves their attributes', async () => {
    const block = makeBlock([
      'Fee<sup><a class="footnote" href="/other#legal-1" target="_blank" rel="noopener" data-label="1">1</a></sup>?',
      '<p>Answer</p>',
    ]);
    await decorate(block);

    expect(block.querySelector('summary sup').textContent).toBe('1');
    expect(block.querySelector('summary a')).toBeNull();
    const link = block.querySelector('.accordion-item-title sup a');
    expect(link.getAttribute('href')).toBe('/other#legal-1');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener');
    expect(link.dataset.label).toBe('1');
    expect(link.getAttribute('aria-label')).toBe('View Legal Disclaimers 1');
    expect(block.querySelector('.accordion-item-body').textContent).toBe('Answer');
  });

  test('uses localized placeholder text and preserves authored accessible labels', async () => {
    fetchLocalPlaceholders.mockResolvedValue({ legalDisclaimers: 'Afficher le déni de responsabilité' });
    const block = makeBlock([
      'Frais<sup><a href="#legal-1">1</a>, <a href="#legal-2" aria-label="Custom label">2</a></sup>?',
      'Réponse',
    ]);
    await decorate(block);
    const links = block.querySelectorAll('.accordion-item-title a');
    expect(links[0].getAttribute('aria-label')).toBe('Afficher le déni de responsabilité 1');
    expect(links[1].getAttribute('aria-label')).toBe('Custom label');
  });

  test('warns when the legal placeholder is unavailable and retains the marker label', async () => {
    fetchLocalPlaceholders.mockResolvedValue({});
    const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const block = makeBlock(['Fee<sup><a href="#legal-1">1</a></sup>?', 'Answer']);
      await decorate(block);
      const link = block.querySelector('.accordion-item-title a');
      expect(link.hasAttribute('aria-label')).toBe(false);
      expect(link.textContent).toBe('1');
      expect(warning).toHaveBeenCalledWith('Missing placeholder: legal-disclaimers');
    } finally {
      warning.mockRestore();
    }
  });

  test('preserves all references when only some are repeated in the answer', async () => {
    const block = makeBlock([
      'Fees<sup><a href="#legal-1">1</a>,<a href="#legal-2">2</a></sup>?',
      '<p>Answer<sup><a href="#legal-1">1</a></sup></p>',
    ]);
    await decorate(block);

    expect(block.querySelector('summary sup').textContent).toBe('1,2');
    expect(block.querySelector('summary a')).toBeNull();
    expect(block.querySelector('.accordion-item-title a[href="#legal-1"]')).not.toBeNull();
    expect(block.querySelector('.accordion-item-title a[href="#legal-2"]')).not.toBeNull();
    expect(block.querySelector('.accordion-item-body a[href="#legal-1"]')).not.toBeNull();
  });

  test('activating a title legal link reveals the disclaimer without opening the accordion', async () => {
    Element.prototype.scrollIntoView = jest.fn();
    document.body.innerHTML = `
      <div class="disclaimers"><details><summary>Legal Disclaimers</summary><ul>
        <li id="legal-ddagger" data-label="‡" tabindex="-1">Trademark terms</li>
      </ul></details></div>
    `;
    const block = makeBlock(['Question<sup>‡</sup>', '<p>Answer</p>']);
    document.body.append(block);
    linkFootnotes(block);
    await decorate(block);

    const itemRow = block.querySelector('.accordion-item-row');
    const item = itemRow.querySelector('.accordion-item');
    const link = itemRow.querySelector('.accordion-item-title a');
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(item.contains(link)).toBe(false);
    expect(item.open).toBe(false);
    expect(document.querySelector('.disclaimers details').open).toBe(true);
    expect(document.activeElement.id).toBe('legal-ddagger');
  });

  test('preserves repeated inline markers and does not toggle an open answer', async () => {
    Element.prototype.scrollIntoView = jest.fn();
    document.body.innerHTML = `
      <div class="disclaimers"><details><summary>Legal Disclaimers</summary><ul>
        <li id="legal-1" data-label="1" tabindex="-1">Terms</li>
      </ul></details></div>
    `;
    const block = makeBlock(['A<sup>1</sup> and B<sup>1</sup>?', '<p>Answer</p>']);
    document.body.append(block);
    linkFootnotes(block);
    await decorate(block);

    const links = block.querySelectorAll('.accordion-item-title a[href="#legal-1"]');
    const item = block.querySelector('.accordion-item');
    item.open = true;
    expect(links).toHaveLength(2);
    links[1].click();
    expect(item.open).toBe(true);
    expect(document.activeElement.id).toBe('legal-1');
  });

  test('leaves plain superscripts and answer links intact', async () => {
    const block = makeBlock(['Fee<sup>1</sup>?', '<p>Read <a href="/fees">fee details</a>.</p>']);
    await decorate(block);

    expect(block.querySelector('summary sup').textContent).toBe('1');
    expect(block.querySelector('.accordion-item-body a').getAttribute('href')).toBe('/fees');
    expect(block.querySelectorAll('.accordion-item-body > p')).toHaveLength(1);
  });
});

describe('accordion decorate — single-cell toggle row', () => {
  test('single-cell row becomes a toggle button with aria-expanded=false', async () => {
    const block = makeBlock(['Q1', 'A1'], ['Show more'], ['Q2', 'A2']);
    await decorate(block);

    const toggle = block.querySelector('.accordion-toggle');
    expect(toggle).not.toBeNull();
    expect(toggle.tagName).toBe('BUTTON');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.querySelector('span').textContent).toBe('Show more');
  });

  test('rows after the toggle row go into an accordion-more div that is hidden', async () => {
    const block = makeBlock(
      ['Q1', 'A1'],
      ['Show more'],
      ['Q2<sup><a href="#legal-2">2</a></sup>', 'A2'],
      ['Q3', 'A3'],
    );
    await decorate(block);

    const more = block.querySelector('.accordion-more');
    expect(more).not.toBeNull();
    expect(more.hidden).toBe(true);
    expect(more.querySelectorAll('.accordion-item')).toHaveLength(2);
    expect(more.querySelector('.accordion-item-title a[href="#legal-2"]')).not.toBeNull();
  });

  test('rows before the toggle row remain directly in the block', async () => {
    const block = makeBlock(['Q1', 'A1'], ['Show more'], ['Q2', 'A2']);
    await decorate(block);

    // Q1 is a direct child accordion-item of the block
    const directItems = [...block.querySelectorAll(':scope > .accordion-item')];
    expect(directItems).toHaveLength(1);
    expect(directItems[0].querySelector('summary').textContent).toBe('Q1');
  });

  test('clicking the toggle button reveals and hides accordion-more', async () => {
    const block = makeBlock(['Q1', 'A1'], ['Show more'], ['Q2', 'A2']);
    await decorate(block);

    const toggle = block.querySelector('.accordion-toggle');
    const more = block.querySelector('.accordion-more');

    toggle.click();
    expect(more.hidden).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    toggle.click();
    expect(more.hidden).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('accordion decorate — split class layout', () => {
  test('distributes items into two .accordion-col divs', async () => {
    const block = makeBlock(
      ['Q1<sup><a href="#legal-1">1</a></sup>', 'A1'],
      ['Q2', 'A2'],
      ['Q3', 'A3'],
      ['Q4', 'A4'],
    );
    block.classList.add('split');
    await decorate(block);

    const cols = block.querySelectorAll(':scope > .accordion-col');
    expect(cols).toHaveLength(2);
    const titles = (col) => [...col.querySelectorAll('summary')].map((s) => s.textContent.trim().slice(0, 2));
    expect(titles(cols[0])).toEqual(['Q1', 'Q2']);
    expect(titles(cols[1])).toEqual(['Q3', 'Q4']);
    expect(cols[0].querySelector('.accordion-item-row > .accordion-item-title a[href="#legal-1"]')).not.toBeNull();
  });

  test('split with odd number of items puts the extra in col 0', async () => {
    const block = makeBlock(['Q1', 'A1'], ['Q2', 'A2'], ['Q3', 'A3']);
    block.classList.add('split');
    await decorate(block);

    const cols = block.querySelectorAll(':scope > .accordion-col');
    expect(cols[0].querySelectorAll('.accordion-item')).toHaveLength(2);
    expect(cols[1].querySelectorAll('.accordion-item')).toHaveLength(1);
  });
});

describe('accordion decorate — one item open at a time', () => {
  beforeEach(() => {
    Element.prototype.animate = () => ({ cancel() {}, set onfinish(done) { done(); } });
  });

  afterEach(() => {
    delete Element.prototype.animate;
  });

  test('opening an item closes the one already open', async () => {
    const block = makeBlock(['Q1', 'A1'], ['Show more'], ['Q2', 'A2']);
    block.classList.add('accordion');
    await decorate(block);
    const [first, second] = block.querySelectorAll('.accordion-item');

    first.querySelector('summary').click();
    expect(first.open).toBe(true);

    second.querySelector('summary').click();
    expect(second.open).toBe(true);
    expect(first.open).toBe(false);

    second.querySelector('summary').click();
    expect(second.open).toBe(false);
  });
});
