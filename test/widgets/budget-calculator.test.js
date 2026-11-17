import decorate from '../../widgets/budget-calculator/budget-calculator.js';

describe('budget calculator embedded landmark', () => {
  let observe;

  beforeEach(() => {
    document.body.innerHTML = '<main><h1>Student Budget Calculator</h1><div id="widget"><iframe></iframe></div></main>';
    document.documentElement.lang = 'en-CA';
    observe = jest.fn();
  });

  afterEach(() => {
    document.body.innerHTML = '';
    document.documentElement.lang = 'en';
  });

  function loadFrame() {
    const frame = document.querySelector('iframe');
    frame.contentDocument.open();
    frame.contentDocument.write('<html><body></body></html>');
    frame.contentDocument.close();
    frame.contentDocument.body.innerHTML = '<main class="section-grey-light"><div id="root"></div></main>';
    frame.contentWindow.ResizeObserver = jest.fn(() => ({ observe }));
    frame.dispatchEvent(new Event('load'));
    return frame;
  }

  test.each([
    ['en-CA', 'Student Budget Calculator', 'en'],
    ['fr-CA', 'Calculatrice de budget étudiant', 'fr'],
  ])('preserves and names the iframe main for %s', (lang, title, queryLang) => {
    document.documentElement.lang = lang;
    document.querySelector('h1').textContent = title;
    decorate(document.getElementById('widget'));
    const frame = loadFrame();
    expect(frame.title).toBe(title);
    expect(frame.src).toContain(`?lang=${queryLang}`);
    expect(frame.contentDocument.querySelector('main').getAttribute('aria-label')).toBe(title);
    expect(document.querySelector('main').hasAttribute('aria-label')).toBe(false);
    expect(observe).toHaveBeenCalledWith(frame.contentDocument.getElementById('root'));
  });

  test('uses a localized fallback when the outer page heading is absent', () => {
    document.documentElement.lang = 'fr';
    document.querySelector('h1').remove();
    decorate(document.getElementById('widget'));
    const frame = loadFrame();
    expect(frame.title).toBe('Calculatrice de budget étudiant');
    expect(frame.contentDocument.querySelector('main').getAttribute('aria-label')).toBe(frame.title);
  });
});
