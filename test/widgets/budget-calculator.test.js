import decorate from '../../widgets/budget-calculator/budget-calculator.js';
import fetchLocalPlaceholders from '../../utils/placeholders.js';

jest.mock('../../utils/placeholders.js');

describe('budget calculator embedded landmark', () => {
  let observe;

  beforeEach(() => {
    document.body.innerHTML = '<main><h1>Student Budget Calculator</h1><div id="widget"><iframe></iframe></div></main>';
    document.documentElement.lang = 'en-CA';
    observe = jest.fn();
    fetchLocalPlaceholders.mockReset();
  });

  afterEach(() => {
    const frame = document.querySelector('iframe');
    frame?.contentWindow.dispatchEvent(new Event('pagehide'));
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
  ])('preserves and names the iframe main for %s', async (lang, title, queryLang) => {
    document.documentElement.lang = lang;
    document.querySelector('h1').textContent = title;
    await decorate(document.getElementById('widget'));
    const frame = loadFrame();
    expect(frame.title).toBe(title);
    expect(frame.src).toContain(`?lang=${queryLang}`);
    expect(frame.contentDocument.querySelector('main').getAttribute('aria-label')).toBe(title);
    expect(document.querySelector('main').hasAttribute('aria-label')).toBe(false);
    expect(observe).toHaveBeenCalledWith(frame.contentDocument.getElementById('root'));
    expect(fetchLocalPlaceholders).not.toHaveBeenCalled();
  });

  test.each([
    ['en', 'Student Budget Calculator', false],
    ['fr', 'Calculatrice de budget étudiant', false],
    ['en', 'Student Budget Calculator', true],
    ['fr', 'Calculatrice de budget étudiant', true],
  ])('uses placeholders for %s with a missing or blank heading (%s, %s)', async (lang, title, blank) => {
    document.documentElement.lang = lang;
    if (blank) document.querySelector('h1').textContent = '   ';
    else document.querySelector('h1').remove();
    fetchLocalPlaceholders.mockResolvedValue({ budgetCalculatorTitle: title });
    await decorate(document.getElementById('widget'));
    const frame = loadFrame();
    expect(frame.title).toBe(title);
    expect(frame.contentDocument.querySelector('main').getAttribute('aria-label')).toBe(frame.title);
    expect(fetchLocalPlaceholders).toHaveBeenCalledTimes(1);
  });

  test.each([undefined, '', '   '])('rejects a missing or empty placeholder (%s)', async (title) => {
    document.querySelector('h1').remove();
    fetchLocalPlaceholders.mockResolvedValue({ budgetCalculatorTitle: title });
    await expect(decorate(document.getElementById('widget')))
      .rejects.toThrow('Missing budget-calculator-title placeholder');
    expect(document.querySelector('iframe').hasAttribute('src')).toBe(false);
  });

  test('positions the modal within the visible iframe on parent scroll', async () => {
    await decorate(document.getElementById('widget'));
    const frame = loadFrame();
    const rect = jest.spyOn(frame, 'getBoundingClientRect').mockReturnValue({ top: -240 });
    const { style } = frame.contentDocument.documentElement;
    window.dispatchEvent(new Event('scroll'));
    expect(style.getPropertyValue('--calculator-viewport-top')).toBe('240px');
    expect(style.getPropertyValue('--calculator-viewport-height')).toBe(`${window.innerHeight}px`);
    rect.mockReturnValue({ top: 100 });
    window.dispatchEvent(new Event('resize'));
    expect(style.getPropertyValue('--calculator-viewport-top')).toBe('0px');
    expect(style.getPropertyValue('--calculator-viewport-height')).toBe(`${window.innerHeight - 100}px`);
    frame.contentWindow.dispatchEvent(new Event('pagehide'));
  });

  test('maps iframe scroll targets to the parent page', () => {
    decorate(document.getElementById('widget'));
    const frame = loadFrame();
    jest.spyOn(frame, 'getBoundingClientRect').mockReturnValue({ top: 120 });
    const scroll = jest.spyOn(window, 'scrollTo').mockImplementation(() => {});

    frame.contentWindow.scrollTo(0, 0);
    expect(scroll).toHaveBeenLastCalledWith({
      top: 120,
      behavior: 'smooth',
    });

    frame.contentWindow.scrollTo({ top: 480, behavior: 'auto' });
    expect(scroll).toHaveBeenLastCalledWith({
      top: 600,
      behavior: 'auto',
    });
  });
});
