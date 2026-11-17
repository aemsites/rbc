import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import decorate from '../../../blocks/branch-finder/branch-finder.js';
import { getMetadata } from '../../../scripts/aem.js';

/** Build a minimal detached block for branch-finder: one row with one div cell. */
function makeBlock() {
  const block = document.createElement('div');
  const row = document.createElement('div');
  const cell = document.createElement('div');
  cell.textContent = 'Find a branch near you';
  row.append(cell);
  block.append(row);
  return block;
}

describe('branch-finder decorate — smoke test', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    getMetadata.mockImplementation((key) => (key === 'lang' ? 'en-CA' : null));
  });

  describe('branch-finder narrow layout', () => {
    test('allows the card and fieldset to shrink below their intrinsic widths', async () => {
      const style = document.createElement('style');
      style.textContent = readFileSync(
        resolve(__dirname, '../../../blocks/branch-finder/branch-finder.css'),
        'utf8',
      );
      const block = makeBlock();
      block.className = 'branch-finder';
      await decorate(block);
      document.head.append(style);
      document.body.append(block);

      try {
        expect(getComputedStyle(block).minWidth).toBe('0');
        expect(getComputedStyle(block.querySelector('fieldset')).minWidth).toBe('0');
        expect(block.querySelector('input[name="postal"]')).not.toBeNull();
        expect(block.querySelector('button[type="submit"]').textContent).toBe('Search');
      } finally {
        style.remove();
        block.remove();
      }
    });
  });

  test('does not throw with a minimal block', async () => {
    const block = makeBlock();
    await expect(decorate(block)).resolves.not.toThrow();
  });

  test('appends a form with branch-finder-form class', async () => {
    const block = makeBlock();
    await decorate(block);
    expect(block.querySelector('form.branch-finder-form')).not.toBeNull();
  });

  test('form targets the RBC maps URL', async () => {
    const block = makeBlock();
    await decorate(block);
    const form = block.querySelector('form');
    expect(form.action).toBe('https://maps.rbcroyalbank.com/');
  });

  test('first child element gets class branch-finder-copy', async () => {
    const block = makeBlock();
    const copy = block.firstElementChild;
    await decorate(block);
    expect(copy.className).toBe('branch-finder-copy');
  });

  test.each([
    ['fr-CA', 'https://maps.rbcroyalbank.com/fr/', 'https://maps.rbcroyalbank.com/fr/'],
    ['en-CA', 'https://maps.rbcroyalbank.com/', 'https://maps.rbcroyalbank.com/index.php'],
    ['', 'https://maps.rbcroyalbank.com/', 'https://maps.rbcroyalbank.com/index.php'],
  ])('uses locale-appropriate destinations for "%s"', async (lang, action, advanced) => {
    getMetadata.mockImplementation((key) => (key === 'lang' ? lang : null));
    const block = makeBlock();
    await decorate(block);
    const form = block.querySelector('form');

    expect(form.action).toBe(action);
    expect(form.querySelector('a').href).toBe(advanced);
    expect(form.method).toBe('post');
    expect(form.querySelector('input[value="BRANCH"]').checked).toBe(true);

    form.querySelector('input[name="postal"]').value = 'H2Y 1C6';
    ['BRANCH', 'ABM'].forEach((locationType) => {
      form.querySelector(`input[value="${locationType}"]`).checked = true;
      expect([...new FormData(form).entries()]).toEqual([
        ['location_type', locationType],
        ['postal', 'H2Y 1C6'],
      ]);
    });
  });
});
