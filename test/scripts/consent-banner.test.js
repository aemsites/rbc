import decorateConsentBanner from '../../scripts/consent-banner.js';

describe('compact consent banner disclosure', () => {
  beforeEach(() => {
    document.documentElement.lang = 'en-CA';
    document.body.innerHTML = `<div id="onetrust-banner-sdk" class="otFlat bottom">
      <div id="onetrust-policy"><div id="onetrust-policy-text">Original consent wording</div></div>
      <button id="onetrust-accept-btn-handler">Accept</button>
    </div>`;
  });

  afterEach(() => {
    document.documentElement.lang = '';
  });

  test('expands and collapses without changing wording or accepting consent', () => {
    const accept = jest.fn();
    document.getElementById('onetrust-accept-btn-handler').addEventListener('click', accept);
    decorateConsentBanner();
    const button = document.querySelector('.ot-policy-toggle');
    const text = document.getElementById('onetrust-policy-text');
    expect(button.type).toBe('button');
    expect(button.getAttribute('aria-controls')).toBe(text.id);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    button.focus();
    button.click();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.textContent).toBe('Collapse cookie notice');
    expect(text.classList.contains('ot-policy-expanded')).toBe(true);
    expect(document.activeElement).toBe(button);
    button.click();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(text.classList.contains('ot-policy-expanded')).toBe(false);
    expect(text.textContent).toBe('Original consent wording');
    expect(accept).not.toHaveBeenCalled();
  });

  test('uses French labels and tolerates repeated SDK callbacks', () => {
    document.documentElement.lang = 'fr-CA';
    decorateConsentBanner();
    decorateConsentBanner();
    expect(document.querySelectorAll('.ot-policy-toggle')).toHaveLength(1);
    const button = document.querySelector('.ot-policy-toggle');
    expect(button.textContent).toBe('Afficher le texte complet');
    button.click();
    expect(button.textContent).toBe('Réduire le texte');
  });

  test('leaves floating banners and missing text alone', () => {
    document.getElementById('onetrust-banner-sdk').className = 'otFloating';
    decorateConsentBanner();
    expect(document.querySelector('.ot-policy-toggle')).toBeNull();
    document.body.innerHTML = '';
    expect(() => decorateConsentBanner()).not.toThrow();
  });
});
