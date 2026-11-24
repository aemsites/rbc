import observeTelephoneLinks from '../../widgets/budget-calculator/app/telephone-links.js';

describe('student budget calculator telephone links', () => {
  let root;
  let media;
  let updateMedia;
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    root = document.getElementById('root');
    media = {
      matches: false,
      addEventListener: jest.fn((event, callback) => { updateMedia = callback; }),
      removeEventListener: jest.fn(),
    };
    window.matchMedia = jest.fn(() => media);
    observeTelephoneLinks(root);
  });

  afterEach(() => {
    window.dispatchEvent(new Event('pagehide'));
    document.body.innerHTML = '';
    window.matchMedia = originalMatchMedia;
  });

  test.each([
    ['en', '1-800-769-2511'],
    ['fr', '1 800 769\u20112511'],
  ])('handles dynamically rendered %s results and viewport changes', async (locale, label) => {
    document.documentElement.lang = locale;
    root.innerHTML = `<div class="whats-next-row"><span class="tel-number">${label}</span></div>`;
    await Promise.resolve();
    const link = root.querySelector('.tel-number a');
    expect(link.textContent).toBe(label);
    expect(link.hasAttribute('href')).toBe(false);
    expect(link.hasAttribute('tabindex')).toBe(false);
    media.matches = true;
    updateMedia();
    expect(link.getAttribute('href')).toBe('tel:18007692511');
    media.matches = false;
    updateMedia();
    expect(link.hasAttribute('href')).toBe(false);
    expect(link.hasAttribute('tabindex')).toBe(false);

    root.innerHTML = `<div class="whats-next-row"><span class="tel-number">${label}</span></div>`;
    await Promise.resolve();
    media.matches = true;
    updateMedia();
    expect(root.querySelector('a').getAttribute('href')).toBe('tel:18007692511');
  });

  test('leaves other numbers, existing links and unrelated text alone', async () => {
    root.innerHTML = [
      '<div class="whats-next-row">',
      '<span class="tel-number">1-800-769-2512</span>',
      '<span class="tel-number"><a href="tel:18007692512">1-800-769-2511</a></span>',
      '</div>',
      '<span class="tel-number">1-800-769-2511</span>',
    ].join('');
    await Promise.resolve();
    media.matches = true;
    updateMedia();
    const numbers = root.querySelectorAll('.tel-number');
    expect(numbers[0].querySelector('a')).toBeNull();
    expect(numbers[1].querySelector('a').getAttribute('href')).toBe('tel:18007692512');
    expect(numbers[2].querySelector('a')).toBeNull();
  });

  test('uses the parent viewport for an embedded calculator', () => {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const frameRoot = frame.contentDocument.createElement('div');
    frameRoot.innerHTML = '<div class="whats-next-row"><span class="tel-number">1-800-769-2511</span></div>';
    frame.contentDocument.body.append(frameRoot);
    frame.contentWindow.matchMedia = jest.fn();
    observeTelephoneLinks(frameRoot);
    expect(window.matchMedia).toHaveBeenLastCalledWith('(max-width: 639px)');
    expect(frame.contentWindow.matchMedia).not.toHaveBeenCalled();
    frame.contentWindow.dispatchEvent(new frame.contentWindow.Event('pagehide'));
  });
});
