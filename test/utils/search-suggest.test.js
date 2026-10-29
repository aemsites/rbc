import wireSuggest from '../../utils/search-suggest.js';

jest.mock('../../utils/config.js', () => jest.fn().mockResolvedValue({
  searchSuggest: {
    baseEndpoint: 'http://suggest.example.com',
    interfaceId: { en: 'test-interface-123' },
  },
}));

async function flushAll() {
  jest.advanceTimersByTime(300);
  // flush 8 microtask ticks without an await-in-loop
  await Promise.resolve().then(() => Promise.resolve()).then(() => Promise.resolve())
    .then(() => Promise.resolve())
    .then(() => Promise.resolve())
    .then(() => Promise.resolve())
    .then(() => Promise.resolve())
    .then(() => Promise.resolve());
}

describe('wireSuggest', () => {
  let form; let input; let suggest; let close; let
    appendSpy;

  beforeEach(() => {
    jest.useFakeTimers();
    form = document.createElement('form');
    input = document.createElement('input');
    input.type = 'text';
    suggest = document.createElement('ul');
    suggest.hidden = true;
    form.append(input);
    document.body.append(form, suggest);
    form.submit = jest.fn();

    appendSpy = jest.spyOn(document.head, 'append').mockImplementation((script) => {
      if (script && script.tagName === 'SCRIPT' && script.src) {
        const cbMatch = script.src.match(/callback=([^&]+)/);
        if (cbMatch) {
          const cbName = decodeURIComponent(cbMatch[1]);
          if (typeof window[cbName] === 'function') {
            window[cbName]([
              { label: 'first suggestion', value: 'first-value' },
              { label: 'second suggestion', value: 'second-value' },
            ]);
          }
        }
      }
    });

    close = wireSuggest(input, suggest, 'srch');
  });

  afterEach(() => {
    jest.useRealTimers();
    appendSpy.mockRestore();
    document.body.innerHTML = '';
  });

  test('returns a close function', () => {
    expect(typeof close).toBe('function');
  });

  test('close function clears the suggestion list and hides it', async () => {
    input.value = 'te';
    input.dispatchEvent(new Event('input'));
    await flushAll();
    expect(suggest.hidden).toBe(false);
    close();
    expect(suggest.hidden).toBe(true);
    expect(suggest.children.length).toBe(0);
  });

  test('input with fewer than 2 chars closes the suggestion list', () => {
    suggest.innerHTML = '<li>old</li>';
    suggest.hidden = false;
    input.value = 'a';
    input.dispatchEvent(new Event('input'));
    expect(suggest.hidden).toBe(true);
    expect(suggest.children.length).toBe(0);
  });

  test('input with 2+ chars fetches suggestions and renders them', async () => {
    input.value = 'te';
    input.dispatchEvent(new Event('input'));
    await flushAll();
    expect(suggest.hidden).toBe(false);
    expect(suggest.children.length).toBe(2);
    expect(suggest.children[0].textContent).toBe('first suggestion');
  });

  test('options have correct id and role attributes', async () => {
    input.value = 'te';
    input.dispatchEvent(new Event('input'));
    await flushAll();
    expect(suggest.children[0].getAttribute('role')).toBe('option');
    expect(suggest.children[0].id).toBe('srch-opt-0');
    expect(suggest.children[0].getAttribute('aria-selected')).toBe('false');
  });

  test('ArrowDown highlights the first option', async () => {
    input.value = 'te';
    input.dispatchEvent(new Event('input'));
    await flushAll();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(suggest.children[0].getAttribute('aria-selected')).toBe('true');
    expect(input.getAttribute('aria-activedescendant')).toBe('srch-opt-0');
  });

  test('ArrowUp cycles backward through options', async () => {
    input.value = 'te';
    input.dispatchEvent(new Event('input'));
    await flushAll();
    // With active=-1 and 2 options: (-1 - 1 + 2) % 2 = 0  → first option selected
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(suggest.children[0].getAttribute('aria-selected')).toBe('true');
    // Second ArrowUp: (0 - 1 + 2) % 2 = 1 → last option
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(suggest.children[1].getAttribute('aria-selected')).toBe('true');
  });

  test('ArrowDown wraps from last to first', async () => {
    input.value = 'te';
    input.dispatchEvent(new Event('input'));
    await flushAll();
    // 2 options: down twice to reach index 1, third down wraps to 0
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(suggest.children[0].getAttribute('aria-selected')).toBe('true');
  });

  test('Enter submits the active option value', async () => {
    input.value = 'te';
    input.dispatchEvent(new Event('input'));
    await flushAll();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(form.submit).toHaveBeenCalled();
    expect(input.value).toBe('first suggestion');
  });

  test('Enter does nothing when no option is active', async () => {
    input.value = 'te';
    input.dispatchEvent(new Event('input'));
    await flushAll();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(form.submit).not.toHaveBeenCalled();
  });

  test('mousedown on an option submits its value', async () => {
    input.value = 'te';
    input.dispatchEvent(new Event('input'));
    await flushAll();
    const option = suggest.children[1];
    const mouseEvent = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    option.dispatchEvent(mouseEvent);
    expect(mouseEvent.defaultPrevented).toBe(true);
    expect(form.submit).toHaveBeenCalled();
    expect(input.value).toBe('second-value');
  });

  test('aria-expanded toggles with suggestion list', async () => {
    input.value = 'te';
    input.dispatchEvent(new Event('input'));
    await flushAll();
    expect(input.getAttribute('aria-expanded')).toBe('true');
    close();
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  test('ArrowDown does nothing when list is empty', () => {
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(input.hasAttribute('aria-activedescendant')).toBe(false);
  });
});
