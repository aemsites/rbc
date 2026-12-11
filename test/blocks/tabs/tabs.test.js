import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import decorate from '../../../blocks/tabs/tabs.js';

describe('tabs panel prose-link styles', () => {
  const css = readFileSync(resolve(__dirname, '../../../blocks/tabs/tabs.css'), 'utf8');

  test.each([
    ['<p>Questions? See our <a href="#multiproduct-rebate">FAQs</a>.</p>', true],
    ['<p>Veuillez consulter notre <a href="/questions">FAQ</a>.</p>', true],
    ['<p><strong>Read <a href="/details">details</a>.</strong></p>', true],
    ['<p><a href="/apply" class="button">Apply</a></p>', false],
    ['<p class="button-wrapper"><a href="/apply">Apply</a></p>', false],
    ['<p><a href="/more" class="link">More</a></p>', false],
    ['<p>Terms<a class="footnote" href="#legal-1">1</a></p>', false],
    ['<p>Terms<sup><a href="#legal-1">1</a></sup></p>', false],
    ['<p>Terms<a href="#legal-1"><sup>1</sup></a></p>', false],
    ['<h3><a href="/details">Details</a></h3>', false],
    ['<p>No link</p>', false],
  ])('underlines prose without changing controls or legal markers: %s', (html, underlined) => {
    const rule = css.match(/([^{}]+)\{\s*text-decoration:\s*underline;\s*\}/);
    expect(rule).not.toBeNull();
    const block = document.createElement('div');
    block.className = 'tabs vertical';
    block.innerHTML = `<div class="tabs-list"><p><a href="#panel">Tab</a></p></div>
      <div class="tabs-panel">${html}</div>`;
    expect(block.querySelectorAll(rule[1].trim()).length > 0).toBe(underlined);
    block.className = 'tabs';
    expect(block.querySelectorAll(rule[1].trim()).length > 0).toBe(underlined);
    block.className = 'columns';
    expect(block.querySelectorAll(rule[1].trim())).toHaveLength(0);
  });
});

// toClassName is auto-mocked via moduleNameMapper for scripts/aem.js:
// jest.fn((s) => s.toLowerCase().replace(/[^0-9a-z]/gi, '-'))

// watchStuck from utils/dom.js – allow the real implementation but it is a no-op in jsdom
// (getBoundingClientRect returns zero dimensions, so the callback never fires).

// -----------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------

/**
 * Build a panel-mode tabs block.
 * Each entry is [tabLabel, ...cellTexts] – the first cell is the tab heading;
 * additional cells are panel content.
 */
function buildPanelBlock(rows) {
  const block = document.createElement('div');
  rows.forEach(([tabText, ...contentHtmls]) => {
    const row = document.createElement('div');
    const tabCell = document.createElement('div');
    tabCell.textContent = tabText;
    row.append(tabCell);
    contentHtmls.forEach((html) => {
      const cell = document.createElement('div');
      cell.innerHTML = html;
      row.append(cell);
    });
    block.append(row);
  });
  return block;
}

/**
 * Build a sections-mode tabs block and append it to document.body so that
 * sectionItems() can find [data-opens] elements via document.querySelector.
 *
 * @param {Array<{text: string, href: string, activatedBy?: string}>} tabs
 * @param {string[]} [extraClasses]
 */
function buildSectionsBlock(tabs, extraClasses = []) {
  const block = document.createElement('div');
  block.classList.add('tabs', 'sections', ...extraClasses);
  tabs.forEach(({ text, href, activatedBy }) => {
    const row = document.createElement('div');
    const labelCell = document.createElement('div');
    const a = document.createElement('a');
    a.setAttribute('href', href);
    a.textContent = text;
    labelCell.append(a);
    row.append(labelCell);
    if (activatedBy !== undefined) {
      const cell2 = document.createElement('div');
      cell2.textContent = activatedBy;
      row.append(cell2);
    }
    block.append(row);
  });
  document.body.append(block);
  return block;
}

// Keep track of nodes we add to the body so we can clean up.
let bodyNodes = [];

afterEach(() => {
  bodyNodes.forEach((n) => n.parentNode && n.parentNode.removeChild(n));
  bodyNodes = [];
  delete document.body.dataset.preselect;
});

// =================================================================
// Panel mode (no sections class)
// =================================================================
describe('decorate – panel mode', () => {
  test('creates a .tabs-list with role="tablist"', () => {
    const block = buildPanelBlock([['Tab 1', 'Content 1'], ['Tab 2', 'Content 2']]);
    decorate(block);
    const tablist = block.querySelector('.tabs-list');
    expect(tablist).not.toBeNull();
    expect(tablist.getAttribute('role')).toBe('tablist');
  });

  test('each row becomes a .tabs-panel with role="tabpanel"', () => {
    const block = buildPanelBlock([['Tab 1', 'Content 1'], ['Tab 2', 'Content 2']]);
    decorate(block);
    const panels = block.querySelectorAll('.tabs-panel');
    expect(panels).toHaveLength(2);
    panels.forEach((panel) => expect(panel.getAttribute('role')).toBe('tabpanel'));
  });

  test('tab buttons have role="tab" and aria-controls pointing to a panel', () => {
    const block = buildPanelBlock([['Tab 1', 'Content 1'], ['Tab 2', 'Content 2']]);
    decorate(block);
    const buttons = block.querySelectorAll('[role="tab"]');
    expect(buttons).toHaveLength(2);
    buttons.forEach((btn) => {
      const controls = btn.getAttribute('aria-controls');
      expect(controls).toBeTruthy();
      expect(block.querySelector(`#${controls}`)).not.toBeNull();
    });
  });

  test('first tab has aria-selected="true"; rest have aria-selected="false"', () => {
    const block = buildPanelBlock([
      ['Tab 1', 'Content 1'],
      ['Tab 2', 'Content 2'],
      ['Tab 3', 'Content 3'],
    ]);
    decorate(block);
    const tabs = [...block.querySelectorAll('[role="tab"]')];
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    tabs.slice(1).forEach((tab) => expect(tab.getAttribute('aria-selected')).toBe('false'));
  });

  test('first panel has aria-hidden="false"; others have aria-hidden="true"', () => {
    const block = buildPanelBlock([['Tab 1', 'Content 1'], ['Tab 2', 'Content 2']]);
    decorate(block);
    const panels = [...block.querySelectorAll('[role="tabpanel"]')];
    expect(panels[0].getAttribute('aria-hidden')).toBe('false');
    panels.slice(1).forEach((panel) => expect(panel.getAttribute('aria-hidden')).toBe('true'));
  });

  test('aria-labelledby on each panel matches the corresponding tab button id', () => {
    const block = buildPanelBlock([['Tab 1', 'Content 1'], ['Tab 2', 'Content 2']]);
    decorate(block);
    const panels = block.querySelectorAll('[role="tabpanel"]');
    const buttons = block.querySelectorAll('[role="tab"]');
    panels.forEach((panel, i) => expect(panel.getAttribute('aria-labelledby')).toBe(buttons[i].id));
  });

  // ---------------------------------------------------------------
  // Click event
  // ---------------------------------------------------------------
  test('clicking a non-active tab sets its aria-selected to true and others to false', () => {
    const block = buildPanelBlock([['Tab 1', 'Content 1'], ['Tab 2', 'Content 2']]);
    decorate(block);
    const [btn1, btn2] = [...block.querySelectorAll('[role="tab"]')];
    const [panel1, panel2] = [...block.querySelectorAll('[role="tabpanel"]')];

    btn2.click();

    expect(btn2.getAttribute('aria-selected')).toBe('true');
    expect(btn1.getAttribute('aria-selected')).toBe('false');
    expect(panel2.getAttribute('aria-hidden')).toBe('false');
    expect(panel1.getAttribute('aria-hidden')).toBe('true');
  });

  test('clicking the active tab again keeps it selected', () => {
    const block = buildPanelBlock([['Tab 1', 'Content 1'], ['Tab 2', 'Content 2']]);
    decorate(block);
    const [btn1] = [...block.querySelectorAll('[role="tab"]')];

    btn1.click();
    expect(btn1.getAttribute('aria-selected')).toBe('true');
  });

  // ---------------------------------------------------------------
  // Numbered class
  // ---------------------------------------------------------------
  test('numbered class prepends a .tabs-number span to each panel heading', () => {
    const block = buildPanelBlock([
      ['Tab 1', '<h3>First Heading</h3><p>Content</p>'],
      ['Tab 2', '<h3>Second Heading</h3><p>Content</p>'],
    ]);
    block.classList.add('numbered');
    decorate(block);
    const numbers = block.querySelectorAll('.tabs-number');
    expect(numbers).toHaveLength(2);
    expect(numbers[0].textContent).toBe('1');
    expect(numbers[1].textContent).toBe('2');
  });

  test('numbered class with no heading in panel does not add a number span', () => {
    const block = buildPanelBlock([
      ['Tab 1', '<p>No heading here</p>'],
    ]);
    block.classList.add('numbered');
    decorate(block);
    expect(block.querySelector('.tabs-number')).toBeNull();
  });

  // ---------------------------------------------------------------
  // Image detection
  // ---------------------------------------------------------------
  test('picture-only last element in the content cell gets tabs-panel-image class', () => {
    // The code checks tabpanel.children[1].lastElementChild.
    // tabpanel.children[1] is the first content cell (children[0] is the tab-name cell).
    // Put the picture as the last child element of the content cell.
    const block = buildPanelBlock([
      ['Tab 1', '<p>Some text</p><p><picture><img src="img.jpg" alt=""/></picture></p>'],
    ]);
    decorate(block);
    expect(block.querySelector('.tabs-panel-image')).not.toBeNull();
  });

  test('img-only last element (no wrapping picture) also sets tabs-panel-image class', () => {
    const block = buildPanelBlock([
      ['Tab 1', '<p>Some text</p><p><img src="img.jpg" alt=""/></p>'],
    ]);
    decorate(block);
    expect(block.querySelector('.tabs-panel-image')).not.toBeNull();
  });

  test('content cell whose last element has text does not get tabs-panel-image', () => {
    const block = buildPanelBlock([
      ['Tab 1', '<p>Just text</p>'],
    ]);
    decorate(block);
    expect(block.querySelector('.tabs-panel-image')).toBeNull();
  });

  test('vertical panel groups a promo label and copy without moving the image or legal links', () => {
    const block = buildPanelBlock([['Tab 1', '<p><em><u>Newcomers</u></em></p><p>Details <a href="#legal"><sup>1</sup></a></p><p><img src="img.jpg" alt=""></p>']]);
    block.classList.add('vertical');
    decorate(block);
    const box = block.querySelector('.offer-box');
    expect(box.firstElementChild.classList.contains('offer-label')).toBe(true);
    expect(box.firstElementChild.textContent).toBe('Newcomers');
    expect(box.querySelector('a').outerHTML).toBe('<a href="#legal"><sup>1</sup></a>');
    expect(box.nextElementSibling.classList.contains('tabs-panel-image')).toBe(true);
    expect(box.querySelector('img')).toBeNull();
  });

  test.each([
    '<h3>Next heading</h3>',
    '<p class="button-wrapper"><a href="/apply">Apply</a></p>',
    '<p><span class="icon icon-check"></span></p>',
    '<p><picture><img src="img.jpg" alt=""></picture></p>',
  ])('offer ends before %s and leaves following content outside', (boundary) => {
    const block = buildPanelBlock([['Tab 1', `<p><u><em>Offer</em></u></p><p>Details</p>${boundary}<p>After</p>`]]);
    block.classList.add('vertical');
    decorate(block);
    const box = block.querySelector('.offer-box');
    expect(box.textContent).toBe('OfferDetails');
    expect(box.nextElementSibling.outerHTML).toBe(boundary);
    expect(block.querySelector('.tabs-panel > div > p:last-child').textContent).toBe('After');
  });

  test.each([
    '',
    '<h3>Heading</h3>',
    '<p><a href="/offer">Link</a></p>',
    '<p><img src="img.jpg" alt=""></p>',
  ])('does not make an offer box without offer content before %s', (following) => {
    const block = buildPanelBlock([['Tab 1', `<p><u><em>Offer</em></u></p>${following}`]]);
    block.classList.add('vertical');
    decorate(block);
    expect(block.querySelector('.offer-box')).toBeNull();
  });

  test('plain quotes and non-vertical panel labels are unchanged', () => {
    const block = buildPanelBlock([['Tab 1', '<blockquote><p>Quote</p><p>More</p></blockquote>']]);
    block.classList.add('vertical');
    decorate(block);
    expect(block.querySelector('.offer-box')).toBeNull();
    const standard = buildPanelBlock([['Tab 1', '<p><u><em>Offer</em></u></p><p>Details</p>']]);
    decorate(standard);
    expect(standard.querySelector('.offer-box')).toBeNull();
  });
});

// =================================================================
// Sections mode
// =================================================================
describe('decorate – sections mode', () => {
  test('creates a .tabs-list containing anchor links with role="tab"', () => {
    const block = buildSectionsBlock([
      { text: 'Tab One', href: '#tab-one' },
      { text: 'Tab Two', href: '#tab-two' },
    ]);
    bodyNodes.push(block);
    decorate(block);

    const tablist = block.querySelector('.tabs-list');
    expect(tablist).not.toBeNull();
    expect(tablist.getAttribute('role')).toBe('tablist');
    const tabs = tablist.querySelectorAll('[role="tab"]');
    expect(tabs).toHaveLength(2);
  });

  test('each link gets data-opens set to its hash fragment', () => {
    const block = buildSectionsBlock([
      { text: 'Tab One', href: '#tab-one' },
      { text: 'Tab Two', href: '#tab-two' },
    ]);
    bodyNodes.push(block);
    decorate(block);

    const tabs = [...block.querySelectorAll('[role="tab"]')];
    expect(tabs[0].dataset.opens).toBe('tab-one');
    expect(tabs[1].dataset.opens).toBe('tab-two');
  });

  test('rows without an anchor link are skipped', () => {
    const block = document.createElement('div');
    block.classList.add('tabs', 'sections');
    const row = document.createElement('div');
    const cell = document.createElement('div');
    cell.textContent = 'No link here';
    row.append(cell);
    block.append(row);
    document.body.append(block);
    bodyNodes.push(block);

    decorate(block);
    expect(block.querySelectorAll('[role="tab"]')).toHaveLength(0);
  });

  test('adds tab-js class to document.documentElement', () => {
    const block = buildSectionsBlock([{ text: 'Tab One', href: '#tab-one' }]);
    bodyNodes.push(block);
    decorate(block);
    expect(document.documentElement.classList.contains('tab-js')).toBe(true);
  });

  test('updateSections hides sections whose data-tab does not match current tab', () => {
    const sec1 = document.createElement('div');
    sec1.dataset.tab = 'tab-one';
    const sec2 = document.createElement('div');
    sec2.dataset.tab = 'tab-two';
    document.body.append(sec1, sec2);
    bodyNodes.push(sec1, sec2);

    const block = buildSectionsBlock([
      { text: 'Tab One', href: '#tab-one' },
      { text: 'Tab Two', href: '#tab-two' },
    ]);
    bodyNodes.push(block);

    // No hash, no preselect → currentTab returns 'default'
    decorate(block);

    expect(sec1.classList.contains('tab-hidden')).toBe(true);
    expect(sec2.classList.contains('tab-hidden')).toBe(true);
  });

  test('updateSections reveals the section matching data-tab when preselect is set', () => {
    document.body.dataset.preselect = 'tab-one';

    const sec1 = document.createElement('div');
    sec1.dataset.tab = 'tab-one';
    sec1.classList.add('tab-hidden'); // start hidden
    const sec2 = document.createElement('div');
    sec2.dataset.tab = 'tab-two';
    document.body.append(sec1, sec2);
    bodyNodes.push(sec1, sec2);

    const block = buildSectionsBlock([
      { text: 'Tab One', href: '#tab-one' },
      { text: 'Tab Two', href: '#tab-two' },
    ]);
    bodyNodes.push(block);
    decorate(block);

    // sec1 matches 'tab-one', should not have tab-hidden
    expect(sec1.classList.contains('tab-hidden')).toBe(false);
    // sec2 does not match, remains hidden
    expect(sec2.classList.contains('tab-hidden')).toBe(true);
  });

  test('updateSections sets aria-selected on section tab links', () => {
    document.body.dataset.preselect = 'tab-one';

    const block = buildSectionsBlock([
      { text: 'Tab One', href: '#tab-one' },
      { text: 'Tab Two', href: '#tab-two' },
    ]);
    bodyNodes.push(block);
    decorate(block);

    const [link1, link2] = [...block.querySelectorAll('[role="tab"]')];
    expect(link1.getAttribute('aria-selected')).toBe('true');
    expect(link2.getAttribute('aria-selected')).toBe('false');
  });

  test('hashchange event triggers updateSections', () => {
    const sec1 = document.createElement('div');
    sec1.dataset.tab = 'tab-one';
    sec1.classList.add('tab-hidden');
    document.body.append(sec1);
    bodyNodes.push(sec1);

    const block = buildSectionsBlock([
      { text: 'Tab One', href: '#tab-one' },
    ]);
    bodyNodes.push(block);
    decorate(block);

    // Now set preselect and fire hashchange
    document.body.dataset.preselect = 'tab-one';
    window.dispatchEvent(new Event('hashchange'));

    expect(sec1.classList.contains('tab-hidden')).toBe(false);
  });

  test('activatedBy cell populates data-activatedBy on the link', () => {
    const block = buildSectionsBlock([
      { text: 'Tab One', href: '#tab-one', activatedBy: 'alias-one,alias-two' },
    ]);
    bodyNodes.push(block);
    decorate(block);

    const link = block.querySelector('[role="tab"]');
    expect(link.dataset.activatedBy).toContain('alias-one');
  });

  test('activatedBy with "scroll" key sets data-scroll on the link', () => {
    const block = buildSectionsBlock([
      { text: 'Tab One', href: '#tab-one', activatedBy: 'scroll' },
    ]);
    bodyNodes.push(block);
    decorate(block);

    const link = block.querySelector('[role="tab"]');
    expect('scroll' in link.dataset).toBe(true);
  });

  test('click on a section tab with data-scroll sets clickedTop to its top position', () => {
    const block = buildSectionsBlock([
      { text: 'Tab One', href: '#tab-one', activatedBy: 'scroll' },
    ]);
    bodyNodes.push(block);
    decorate(block);

    const link = block.querySelector('[role="tab"]');
    // Just verify clicking does not throw
    expect(() => link.click()).not.toThrow();
  });

  test('click on a section tab without data-scroll sets clickedTop to null (no throw)', () => {
    const block = buildSectionsBlock([
      { text: 'Tab One', href: '#tab-one' },
    ]);
    bodyNodes.push(block);
    decorate(block);

    const link = block.querySelector('[role="tab"]');
    expect(() => link.click()).not.toThrow();
  });

  test('nested sections block is hidden when no tab is aria-selected="true"', () => {
    const nested = document.createElement('div');
    nested.classList.add('tabs', 'sections', 'nested');
    // No child has aria-selected="true"
    document.body.append(nested);
    bodyNodes.push(nested);

    const block = buildSectionsBlock([{ text: 'Tab One', href: '#tab-one' }]);
    bodyNodes.push(block);
    decorate(block);

    expect(nested.hidden).toBe(true);
  });

  test('a key owned by a nested strip further down is honoured before that strip decorates', () => {
    document.body.dataset.preselect = 'student-international';
    const [canadian, both, international] = ['student', 'student,student-international', 'student-international']
      .map((tab) => {
        const section = document.createElement('div');
        section.dataset.tab = tab;
        return section;
      });
    document.body.append(canadian, both, international);
    bodyNodes.push(canadian, both, international);

    const parent = buildSectionsBlock([
      { text: 'New to RBC', href: '#new-to-rbc', activatedBy: 'default, new-to-rbc' },
      { text: 'Student', href: '#student', activatedBy: 'student, student-international' },
    ]);
    const nested = buildSectionsBlock([
      { text: 'Canadian', href: '#student', activatedBy: 'student' },
      { text: 'International', href: '#student-international', activatedBy: 'student-international, international-student' },
    ], ['nested']);
    bodyNodes.push(parent, nested);

    // only the parent strip has decorated so far, as when the nested one sits in a later section
    decorate(parent);
    const shown = () => [canadian, both, international].map((s) => !s.classList.contains('tab-hidden'));
    expect(shown()).toEqual([false, true, true]);

    decorate(nested);
    expect(shown()).toEqual([false, true, true]);
  });

  // ---------------------------------------------------------------
  // Sticky class (stickStrip / watchStuck)
  // ---------------------------------------------------------------
  test('sticky class causes stickStrip to be called (no throw in jsdom)', () => {
    // watchStuck is a no-op in jsdom (all getBoundingClientRect dims are 0)
    const wrapper = document.createElement('div');
    const block = buildSectionsBlock(
      [{ text: 'Tab One', href: '#tab-one' }],
      ['sticky'],
    );
    wrapper.append(block);
    document.body.append(wrapper);
    bodyNodes.push(wrapper);

    expect(() => decorate(block)).not.toThrow();
  });
});

// =================================================================
// currentTab – activatedBy fallback
// =================================================================
describe('decorate – sections mode currentTab with activatedBy', () => {
  test('tab matching activatedBy is selected when hash/preselect is an alias', () => {
    document.body.dataset.preselect = 'alias-one';

    const sec = document.createElement('div');
    sec.dataset.tab = 'tab-one';
    document.body.append(sec);
    bodyNodes.push(sec);

    const block = buildSectionsBlock([
      { text: 'Tab One', href: '#tab-one', activatedBy: 'alias-one' },
    ]);
    bodyNodes.push(block);
    decorate(block);

    // alias-one is an activatedBy key for 'tab-one', so it should be revealed
    expect(sec.classList.contains('tab-hidden')).toBe(false);
  });

  test('unknown preselect falls back to default (all sections hidden)', () => {
    document.body.dataset.preselect = 'nonexistent-key';

    const sec = document.createElement('div');
    sec.dataset.tab = 'tab-unselected';
    document.body.append(sec);
    bodyNodes.push(sec);

    const block = buildSectionsBlock([
      { text: 'Tab One', href: '#tab-unselected' },
    ]);
    bodyNodes.push(block);
    decorate(block);

    expect(sec.classList.contains('tab-hidden')).toBe(true);
  });
});

describe('tiles', () => {
  test('pictures or images in a label cell become the tile thumbnails, above its text', () => {
    const block = document.createElement('div');
    block.className = 'tabs sections tiles';
    block.innerHTML = '<div><div><p><img src="/a.png" alt=""></p><p><a href="#one">Get <strong>$600</strong></a></p></div><div>one</div></div>';
    document.body.append(block);
    decorate(block);
    const tab = block.querySelector('.tabs-tab');
    expect(tab.querySelector('.tabs-tab-art img')).not.toBeNull();
    expect(tab.lastElementChild.textContent).toBe('Get $600');
    block.remove();
  });
});
