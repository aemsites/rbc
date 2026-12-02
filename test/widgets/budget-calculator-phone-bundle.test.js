import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const bundle = readFileSync('widgets/budget-calculator/app/main-lHUAo_Mi.js', 'utf8');
const component = bundle.match(/function RBCPhoneLink\(\{label:e\}\)\{.*?\}var Ry,i8,Ky,A8,s8,sg=\{exports:\{\}\}/)?.[0]
  .replace(/var Ry,i8,Ky,A8,s8,sg=\{exports:\{\}\}$/, '');

describe('budget calculator bundled phone link', () => {
  test('styles only the mobile phone link as a content link', () => {
    const html = readFileSync('widgets/budget-calculator/app/index.html', 'utf8');
    const styles = new DOMParser().parseFromString(html, 'text/html').querySelector('style').textContent;
    const style = document.createElement('style');
    style.textContent = styles;
    document.head.append(style);
    document.body.innerHTML = '<div id="dvl-wpr"><a class="tel-number" href="tel:18007692511">Phone</a><span class="tel-number">Phone</span><a href="/other">Other</a></div>';

    const [link, span, other] = document.querySelector('#dvl-wpr').children;
    expect(getComputedStyle(link).color).toBe('rgb(0, 106, 195)');
    expect(getComputedStyle(link).textDecoration).toBe('underline');
    expect(getComputedStyle(link).fontWeight).toBe('300');
    expect(getComputedStyle(span).textDecoration).not.toBe('underline');
    expect(getComputedStyle(other).color).not.toBe('rgb(0, 106, 195)');
    style.remove();
    document.body.innerHTML = '';
  });

  test.each([
    ['1-800-769-2511', false],
    ['1 800 769\u20112511', true],
  ])('preserves %s across viewport changes', (label, initialMobile) => {
    expect(component).toBeDefined();
    expect(bundle).toContain('U.jsx(RBCPhoneLink,{label:n("common.callTel")})');

    let mobile = initialMobile;
    let listener;
    let cleanup;
    let state;
    let effectRegistered = false;
    const media = {
      get matches() { return mobile; },
      addEventListener: jest.fn((event, callback) => { listener = callback; }),
      removeEventListener: jest.fn(),
    };
    const parent = { matchMedia: jest.fn(() => media) };
    const H = {
      useState: (initial) => {
        if (state === undefined) state = initial();
        return [state, (value) => { state = value; }];
      },
      useEffect: (effect) => {
        if (!effectRegistered) {
          effectRegistered = true;
          cleanup = effect();
        }
      },
    };
    const U = { jsx: (type, props) => ({ type, props }) };
    const render = runInNewContext(`${component}; RBCPhoneLink`, { H, U, window: { parent } });
    const assertPresentation = (isMobile) => {
      const result = render({ label });
      expect(result.type).toBe(isMobile ? 'a' : 'span');
      expect(result.props.href).toBe(isMobile ? 'tel:18007692511' : undefined);
      expect(result.props.children).toBe(label);
    };

    assertPresentation(initialMobile);
    mobile = !initialMobile;
    listener({ matches: mobile });
    assertPresentation(mobile);
    mobile = initialMobile;
    listener({ matches: mobile });
    assertPresentation(mobile);
    expect(parent.matchMedia).toHaveBeenCalledWith('(max-width: 639px)');
    cleanup();
    expect(media.removeEventListener).toHaveBeenCalledWith('change', listener);
  });
});
