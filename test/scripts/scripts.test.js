import loadGtm, { initDataLayer } from '../../scripts/gtm.js';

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
    window.dataLayer = [{ page: { cms_type: 'aem' } }];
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
