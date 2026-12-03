import decorateTelephoneLinks from '../../utils/telephone-links.js';

describe('telephone links', () => {
  const originalMatchMedia = window.matchMedia;

  let media;
  let mediaListeners;

  beforeEach(() => {
    document.body.innerHTML = '<main></main><footer></footer>';
    document.body.className = '';
    mediaListeners = [];
    media = {
      matches: false,
      addEventListener: jest.fn((event, listener) => {
        if (event === 'change') mediaListeners.push(listener);
      }),
    };
    window.matchMedia = jest.fn(() => media);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    if (originalMatchMedia) window.matchMedia = originalMatchMedia;
    else delete window.matchMedia;
    mediaListeners = [];
  });

  test('removes only the desktop href and restores each authored target on mobile', () => {
    const main = document.querySelector('main');
    main.innerHTML = [
      '<p>Call 1-800-769-2512<a href="tel:18007692511">1-800-769-2512</a>.</p>',
      '<p>Call <a href="tel:18007692511">1-800-769-2511</a>.</p>',
    ].join('');

    decorateTelephoneLinks(document);

    const [pairedLink, standaloneLink] = main.querySelectorAll('a');
    expect(pairedLink.hasAttribute('href')).toBe(false);
    expect(pairedLink.textContent).toBe('1-800-769-2512');
    expect(pairedLink.previousSibling.textContent).toBe('Call 1-800-769-2512');
    expect(standaloneLink.hasAttribute('href')).toBe(false);
    expect(standaloneLink.textContent).toBe('1-800-769-2511');

    media.matches = true;
    mediaListeners.forEach((listener) => listener());
    expect(pairedLink.getAttribute('href')).toBe('tel:18007692511');
    expect(standaloneLink.getAttribute('href')).toBe('tel:18007692511');
    expect(pairedLink.classList.contains('telephone-link-desktop')).toBe(false);
    expect(pairedLink.previousSibling.textContent).toBe('Call 1-800-769-2512');

    media.matches = false;
    mediaListeners.forEach((listener) => listener());
    expect(pairedLink.hasAttribute('href')).toBe(false);
    expect(standaloneLink.hasAttribute('href')).toBe(false);
    expect(pairedLink.classList.contains('telephone-link-desktop')).toBe(true);
  });

  test('applies globally and processes telephone links added after the initial pass', () => {
    const mainLink = document.createElement('a');
    mainLink.href = 'tel:18007692511';
    mainLink.textContent = '1-800-769-2511';
    document.querySelector('main').append(mainLink);

    decorateTelephoneLinks(document);
    decorateTelephoneLinks(document);
    expect(mainLink.hasAttribute('href')).toBe(false);
    expect(window.matchMedia).toHaveBeenCalledTimes(1);
    expect(media.addEventListener).toHaveBeenCalledTimes(1);

    const footerLink = document.createElement('a');
    footerLink.href = 'tel:18007692512';
    footerLink.textContent = '1-800-769-2512';
    document.querySelector('footer').append(footerLink);

    decorateTelephoneLinks(document);
    expect(footerLink.hasAttribute('href')).toBe(false);
    expect(media.addEventListener).toHaveBeenCalledTimes(2);

    media.matches = true;
    mediaListeners.forEach((listener) => listener());
    expect(mainLink.getAttribute('href')).toBe('tel:18007692511');
    expect(footerLink.getAttribute('href')).toBe('tel:18007692512');
  });

  test('does nothing for a missing root, such as a page without a header', () => {
    expect(() => decorateTelephoneLinks(null)).not.toThrow();
  });
});
