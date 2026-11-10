import decorate from '../../../blocks/advisor-finder/advisor-finder.js';
import { createModal } from '../../../blocks/modal/modal.js';

jest.mock('../../../blocks/modal/modal.js', () => ({
  createModal: jest.fn().mockResolvedValue({ showModal: jest.fn() }),
}));

jest.mock('../../../utils/dom.js', () => ({
  escapeHtml: jest.fn((s) => String(s)),
}));

// ---------------------------------------------------------------------------
// Test data
// ---------------------------------------------------------------------------

const contacts = [
  {
    Province: 'Ontario', Email: 'on@rbc.com', Location: 'Toronto', Languages: 'English, French',
  },
  {
    Province: 'Alberta', Email: 'ab@rbc.com', Location: 'Calgary', Languages: 'English',
  },
];

const team = [
  {
    Province: 'Ontario, Quebec',
    Name: 'Jane Smith',
    Nickname: 'Jane',
    Image: '/img.jpg',
    Arrived: '2015',
    Speaks: 'English',
    Quote: 'Great!',
    Bio: '',
  },
  {
    Province: 'Quebec',
    Name: 'Pierre Martin',
    Nickname: '',
    Image: '/img2.jpg',
    Arrived: '2018',
    Speaks: 'French',
    Quote: 'Bonjour',
    Bio: 'My story\n\nPart two',
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a minimal detached block: row 1 = intro label, row 2 = source cell. */
function makeBlock() {
  const block = document.createElement('div');

  const introRow = document.createElement('div');
  const introCell = document.createElement('div');
  introCell.textContent = 'Find an advisor';
  introRow.append(introCell);

  const sourceRow = document.createElement('div');
  const sourceCell = document.createElement('div');
  sourceRow.append(sourceCell);

  block.append(introRow, sourceRow);
  return block;
}

/** Select a value in the province select and submit the form. */
function submitProvince(block, province) {
  const select = block.querySelector('select#advisor-province');
  select.value = province;
  block.querySelector('form.advisor-finder-form')
    .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

// ---------------------------------------------------------------------------
// Smoke tests (original)
// ---------------------------------------------------------------------------

describe('advisor-finder decorate — smoke test', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ contacts: { data: [] }, team: { data: [] } }),
    });
    Element.prototype.scrollIntoView = jest.fn();
  });

  afterEach(() => {
    delete global.fetch;
    jest.restoreAllMocks();
  });

  test('does not throw with a minimal block', async () => {
    const block = makeBlock();
    await expect(decorate(block)).resolves.not.toThrow();
  });

  test('renders a form and a province select inside the block', async () => {
    const block = makeBlock();
    await decorate(block);
    expect(block.querySelector('form.advisor-finder-form')).not.toBeNull();
    expect(block.querySelector('select#advisor-province')).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Tests with real contacts + team data
// ---------------------------------------------------------------------------

describe('advisor-finder decorate — province logic', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ contacts: { data: contacts }, team: { data: team } }),
    });
    Element.prototype.scrollIntoView = jest.fn();
    createModal.mockClear();
  });

  afterEach(() => {
    delete global.fetch;
    jest.restoreAllMocks();
  });

  test('province select has deduped, sorted options from contacts and team', async () => {
    const block = makeBlock();
    await decorate(block);
    const select = block.querySelector('select#advisor-province');
    const options = [...select.options].map((o) => o.value);
    // Placeholder '' plus Alberta, Ontario, Quebec (sorted, deduped)
    expect(options).toEqual(['', 'Alberta', 'Ontario', 'Quebec']);
  });

  test('form submit with Ontario shows the Ontario contact email', async () => {
    const block = makeBlock();
    await decorate(block);
    submitProvince(block, 'Ontario');

    const results = block.querySelector('.advisor-finder-results');
    expect(results.hidden).toBe(false);
    expect(results.innerHTML).toContain('on@rbc.com');
  });

  test('form submit with Ontario shows Jane Smith card and hides Pierre Martin', async () => {
    const block = makeBlock();
    await decorate(block);
    submitProvince(block, 'Ontario');

    const cards = block.querySelector('.advisor-finder-team');
    expect(cards.hidden).toBe(false);
    const items = [...cards.querySelectorAll('li')];
    const jane = items.find((li) => li.dataset.province === 'Ontario, Quebec');
    const pierre = items.find((li) => li.dataset.province === 'Quebec');
    expect(jane.hidden).toBe(false);
    expect(pierre.hidden).toBe(true);
  });

  test('form submit with Quebec shows both Jane and Pierre cards', async () => {
    const block = makeBlock();
    await decorate(block);
    submitProvince(block, 'Quebec');

    const cards = block.querySelector('.advisor-finder-team');
    const items = [...cards.querySelectorAll('li')];
    items.forEach((li) => expect(li.hidden).toBe(false));
  });

  test('form submit with Alberta (no team members) shows empty message', async () => {
    const block = makeBlock();
    await decorate(block);
    submitProvince(block, 'Alberta');

    const empty = block.querySelector('.advisor-finder-empty');
    expect(empty.hidden).toBe(false);
  });

  test('form submit with Ontario (has team members) hides empty message', async () => {
    const block = makeBlock();
    await decorate(block);
    submitProvince(block, 'Ontario');

    const empty = block.querySelector('.advisor-finder-empty');
    expect(empty.hidden).toBe(true);
  });

  test('card with non-empty Bio renders a "Read more" button', async () => {
    const block = makeBlock();
    await decorate(block);

    const cards = block.querySelector('.advisor-finder-team');
    const items = [...cards.querySelectorAll('li')];
    const pierre = items.find((li) => li.dataset.province === 'Quebec');
    expect(pierre.querySelector('button.advisor-finder-more')).not.toBeNull();
  });

  test('card with empty Bio does not render a "Read more" button', async () => {
    const block = makeBlock();
    await decorate(block);

    const cards = block.querySelector('.advisor-finder-team');
    const items = [...cards.querySelectorAll('li')];
    const jane = items.find((li) => li.dataset.province === 'Ontario, Quebec');
    expect(jane.querySelector('button.advisor-finder-more')).toBeNull();
  });

  test('clicking Read more calls createModal and showModal', async () => {
    const showModalMock = jest.fn();
    createModal.mockResolvedValueOnce({ showModal: showModalMock });

    const block = makeBlock();
    await decorate(block);

    const cards = block.querySelector('.advisor-finder-team');
    const pierre = [...cards.querySelectorAll('li')].find((li) => li.dataset.province === 'Quebec');
    const moreBtn = pierre.querySelector('button.advisor-finder-more');
    moreBtn.click();

    // Flush the async click handler
    await new Promise((resolve) => { setTimeout(resolve, 20); });

    expect(createModal).toHaveBeenCalled();
    expect(showModalMock).toHaveBeenCalled();
  });

  test('createModal receives h3 title and paragraph elements from Bio', async () => {
    const showModalMock = jest.fn();
    createModal.mockResolvedValueOnce({ showModal: showModalMock });

    const block = makeBlock();
    await decorate(block);

    const cards = block.querySelector('.advisor-finder-team');
    const pierre = [...cards.querySelectorAll('li')].find((li) => li.dataset.province === 'Quebec');
    pierre.querySelector('button.advisor-finder-more').click();
    await new Promise((resolve) => { setTimeout(resolve, 20); });

    const args = createModal.mock.calls[0][0]; // array of elements
    expect(args[0].tagName).toBe('H3');
    expect(args[0].textContent).toBe('Pierre Martin');
    // Bio 'My story\n\nPart two' → 2 paragraphs
    expect(args.length).toBe(3); // h3 + 2 p
    expect(args[1].tagName).toBe('P');
    expect(args[2].tagName).toBe('P');
  });

  test('contact location is shown in results', async () => {
    const block = makeBlock();
    await decorate(block);
    submitProvince(block, 'Ontario');

    const results = block.querySelector('.advisor-finder-results');
    expect(results.innerHTML).toContain('Toronto');
  });

  test('form submit replaces previous results on re-submission', async () => {
    const block = makeBlock();
    await decorate(block);
    submitProvince(block, 'Ontario');
    submitProvince(block, 'Alberta');

    // Alberta contact, not Ontario contact
    const results = block.querySelector('.advisor-finder-results');
    expect(results.innerHTML).toContain('ab@rbc.com');
    expect(results.innerHTML).not.toContain('on@rbc.com');
  });
});

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------

describe('advisor-finder decorate — fetch failure', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = jest.fn();
  });

  afterEach(() => {
    delete global.fetch;
    jest.restoreAllMocks();
  });

  test('does not throw when fetch rejects', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
    const block = makeBlock();
    await expect(decorate(block)).resolves.not.toThrow();
  });

  test('does not throw when fetch returns non-ok response', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false });
    const block = makeBlock();
    await expect(decorate(block)).resolves.not.toThrow();
  });

  test('renders form even when fetch fails', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
    const block = makeBlock();
    await decorate(block);
    expect(block.querySelector('form.advisor-finder-form')).not.toBeNull();
  });
});
