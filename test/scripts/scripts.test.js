import loadGtm, { initDataLayer } from '../../scripts/gtm.js';
import { getMetadata, loadSection, loadSections } from '../../scripts/aem.js';

jest.mock('../../scripts/aem.js', () => ({
  getMetadata: jest.fn(() => ''),
  loadCSS: jest.fn().mockResolvedValue(),
  loadHeader: jest.fn().mockResolvedValue(),
  loadFooter: jest.fn(),
  loadSection: jest.fn().mockResolvedValue(),
  loadSections: jest.fn().mockResolvedValue(),
  decorateTemplateAndTheme: jest.fn(),
  decorateSections: jest.fn(),
  decorateBlocks: jest.fn(),
}));
jest.mock('../../utils/rates.js', () => ({
  decorateRateCode: jest.fn(),
  decorateRates: jest.fn(),
}));
jest.mock('../../utils/footnotes.js', () => ({
  __esModule: true,
  default: jest.fn(),
  revealLegalHash: jest.fn(),
}));
jest.mock('../../utils/tooltips.js', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('../../utils/disclosures.js', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('../../utils/alert-banner.js', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('../../utils/pzn.js', () => ({}));
jest.mock('../../scripts/gtm.js', () => ({
  __esModule: true,
  initDataLayer: jest.fn(() => {
    window.dataLayer ||= [{ page: { cms_type: 'aem' } }];
  }),
  default: jest.fn(),
}));
jest.mock('../../scripts/consent-check.js', () => {
  window.dataLayer.push({ event: 'OneTrustOnConsentUpdated' });
  return {};
});

const flush = () => new Promise((resolve) => { jest.requireActual('timers').setImmediate(resolve); });

describe('page analytics startup order', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    document.head.innerHTML = '';
    document.body.innerHTML = '<header></header><main></main><footer></footer>';
    delete window.dataLayer;
    getMetadata.mockReturnValue('');
  });

  test.each([
    ['', false],
    ['', true],
    ['?visitor-segment=student', false],
  ])('defers analytics until after content loads for query %s and slot %s', async (query, slot) => {
    window.history.replaceState({}, '', `/fr/comptes-bancaires${query}`);
    if (slot) {
      document.querySelector('main').innerHTML = '<div class="section" data-pzn-slot="hero"></div>';
    }
    getMetadata.mockImplementation((key) => (key === 'lang' ? 'fr-CA' : ''));
    let finishEager;
    loadSection.mockImplementationOnce(() => new Promise((resolve) => { finishEager = resolve; }));
    await jest.isolateModulesAsync(async () => {
      await import('../../scripts/scripts.js');
      await flush();
      expect(initDataLayer).not.toHaveBeenCalled();
      expect(window.dataLayer).toBeUndefined();
      expect(document.documentElement.lang).toBe('fr-CA');
      expect(loadGtm).not.toHaveBeenCalled();
      finishEager();
      await flush();
    });
    expect(initDataLayer.mock.invocationCallOrder[0])
      .toBeGreaterThan(loadSections.mock.invocationCallOrder[0]);
    expect(window.dataLayer).toEqual([
      { page: { cms_type: 'aem' } },
      { event: 'OneTrustOnConsentUpdated' },
    ]);
  });

  test('initializes context before the early personalization consent path', async () => {
    window.history.replaceState({}, '', '/bank-accounts?visitor-segment=student');
    document.querySelector('main').innerHTML = '<div class="section" data-pzn-slot="hero"></div>';
    loadSection.mockImplementationOnce(() => {
      expect(window.dataLayer).toEqual([
        { page: { cms_type: 'aem' } },
        { event: 'OneTrustOnConsentUpdated' },
      ]);
      return Promise.resolve();
    });
    await jest.isolateModulesAsync(async () => {
      await import('../../scripts/scripts.js');
      await flush();
    });
    expect(document.querySelector('[data-pzn-slot]').classList.contains('pzn-loading')).toBe(true);
    expect(initDataLayer).toHaveBeenCalled();
    expect(window.dataLayer).toEqual([
      { page: { cms_type: 'aem' } },
      { event: 'OneTrustOnConsentUpdated' },
    ]);
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test('initializes context before consent and starts GTM only after the delay', async () => {
    window.history.replaceState({}, '', '/bank-accounts');
    await jest.isolateModulesAsync(async () => {
      await import('../../scripts/scripts.js');
      await flush();

      expect(initDataLayer).toHaveBeenCalledTimes(1);
      expect(window.dataLayer).toEqual([
        { page: { cms_type: 'aem' } },
        { event: 'OneTrustOnConsentUpdated' },
      ]);
      expect(loadGtm).not.toHaveBeenCalled();

      await jest.advanceTimersByTimeAsync(2999);
      expect(loadGtm).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      expect(loadGtm).toHaveBeenCalledTimes(1);
    });
  });

  test.each(['?martech=off', '?quick-edit'])('keeps analytics and consent off for %s', async (query) => {
    window.history.replaceState({}, '', `/bank-accounts${query}`);
    await jest.isolateModulesAsync(async () => {
      await import('../../scripts/scripts.js');
      await flush();
      await jest.advanceTimersByTimeAsync(3000);
    });

    expect(window.dataLayer).toBeUndefined();
    expect(initDataLayer).not.toHaveBeenCalled();
    expect(loadGtm).not.toHaveBeenCalled();
  });
});
