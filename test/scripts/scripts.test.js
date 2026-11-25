import loadGtm from '../../scripts/gtm.js';
import {
  getMetadata, loadFooter, loadHeader, loadSection, loadSections,
} from '../../scripts/aem.js';

jest.mock('../../scripts/aem.js', () => ({
  getMetadata: jest.fn(() => ''),
  loadCSS: jest.fn().mockResolvedValue(),
  loadHeader: jest.fn().mockResolvedValue(),
  loadFooter: jest.fn().mockResolvedValue(),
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
jest.mock('../../scripts/gtm.js', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('../../scripts/consent-check.js', () => {
  window.dataLayer.push({ event: 'OneTrustOnConsentUpdated' });
  return {};
});

const flush = () => new Promise((resolve) => { jest.requireActual('timers').setImmediate(resolve); });
const context = expect.objectContaining({
  page: expect.objectContaining({ cms_type: 'aem' }),
  user: { user_id: null, user_id_primary: null, user_type: null },
  marketing: expect.any(Object),
  query_params: expect.any(Object),
});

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
    ['Home|/home', true],
    ['none', false],
    ['', false],
  ])('reserves the campaign breadcrumb row for metadata %s', async (breadcrumb, reservesBreadcrumb) => {
    getMetadata.mockImplementation((key) => {
      if (key === 'header') return 'campaign';
      if (key === 'breadcrumb') return breadcrumb;
      return '';
    });

    await jest.isolateModulesAsync(async () => {
      await import('../../scripts/scripts.js');
      await flush();
    });

    const header = document.querySelector('header');
    expect(header.classList.contains('nav-campaign')).toBe(true);
    expect(header.classList.contains('nav-has-breadcrumb')).toBe(reservesBreadcrumb);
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
    loadSections.mockImplementationOnce(() => {
      expect(window.dataLayer).toBeUndefined();
      return Promise.resolve();
    });
    await jest.isolateModulesAsync(async () => {
      await import('../../scripts/scripts.js');
      await flush();
      expect(window.dataLayer).toBeUndefined();
      expect(document.documentElement.lang).toBe('fr-CA');
      expect(loadGtm).not.toHaveBeenCalled();
      finishEager();
      await flush();
    });
    expect(loadSections).toHaveBeenCalled();
    expect(window.dataLayer).toEqual([
      context,
      { event: 'OneTrustOnConsentUpdated' },
    ]);
  });

  describe('which slots wait for Express', () => {
    const sheet = { data: [{ page: '/bank-accounts', slot: 'hero', agent: 'a-hero' }] };
    const held = () => [...document.querySelectorAll('[data-pzn-slot]')]
      .filter((s) => s.classList.contains('pzn-loading')).map((s) => s.dataset.pznSlot);

    beforeEach(() => {
      global.fetch = jest.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(sheet) });
    });

    afterEach(() => {
      delete global.fetch;
    });

    test('without the worker, slots the sheet owns show their default and the rest wait', async () => {
      window.history.replaceState({}, '', '/bank-accounts?visitor-segment=student');
      document.querySelector('main').innerHTML = '<div class="section" data-pzn-slot="hero"></div><div class="section" data-pzn-slot="promo"></div>';
      await jest.isolateModulesAsync(async () => {
        await import('../../scripts/scripts.js');
        await flush();
      });
      expect(global.fetch).toHaveBeenCalledWith('/pzn-config.json');
      expect(held()).toEqual(['promo']);
    });

    test('a slot that opens a modal never waits', async () => {
      window.history.replaceState({}, '', '/bank-accounts/chequing-accounts/advantage-banking?visitor-segment=student');
      document.querySelector('main').innerHTML = '<div class="section" data-pzn-slot="modal" data-pzn-fragments="/fragments/pzn/modals"></div><div class="section" data-pzn-slot="promo"></div>';
      await jest.isolateModulesAsync(async () => {
        await import('../../scripts/scripts.js');
        await flush();
      });
      expect(held()).toEqual(['promo']);
    });

    test('behind the worker, its settled slots skip the sheet and only the rest wait', async () => {
      window.history.replaceState({}, '', '/bank-accounts?visitor-segment=student');
      document.querySelector('main').innerHTML = '<div class="section" data-pzn-slot="hero" data-pzn-decided=""></div><div class="section" data-pzn-slot="promo"></div>';
      await jest.isolateModulesAsync(async () => {
        await import('../../scripts/scripts.js');
        await flush();
      });
      expect(global.fetch).not.toHaveBeenCalled();
      expect(held()).toEqual(['promo']);
    });
  });

  test('initializes context on the early personalization path without waiting for GTM', async () => {
    window.history.replaceState({}, '', '/bank-accounts?visitor-segment=student');
    document.querySelector('main').innerHTML = '<div class="section" data-pzn-slot="hero"></div>';
    let finishEager;
    loadSection.mockImplementationOnce(() => new Promise((resolve) => { finishEager = resolve; }));
    await jest.isolateModulesAsync(async () => {
      await import('../../scripts/scripts.js');
      await flush();
      expect(window.dataLayer).toEqual([
        context,
        { event: 'OneTrustOnConsentUpdated' },
      ]);
      expect(loadGtm).not.toHaveBeenCalled();
      finishEager();
      await flush();
    });
    expect(document.querySelector('[data-pzn-slot]').classList.contains('pzn-loading')).toBe(true);
    expect(window.dataLayer).toEqual([
      context,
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

      expect(window.dataLayer).toEqual([
        context,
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
    expect(loadGtm).not.toHaveBeenCalled();
  });

  test('applies responsive telephone links to page and loaded header, not footer', async () => {
    document.querySelector('main').innerHTML = '<p>Call <a href="tel:18007692511">1-800-769-2511</a></p>';
    document.querySelector('footer').innerHTML = '<a href="tel:18007692513">1-800-769-2513</a>';
    loadHeader.mockImplementation(() => {
      document.querySelector('header').innerHTML = '<a href="tel:18007692512">1-800-769-2512</a>';
      return Promise.resolve();
    });
    loadFooter.mockImplementation(() => {
      document.querySelector('footer').innerHTML = '<a href="tel:18007692513">1-800-769-2513</a>';
      return Promise.resolve();
    });
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = jest.fn(() => ({
      matches: false,
      addEventListener: jest.fn(),
    }));

    try {
      await jest.isolateModulesAsync(async () => {
        await import('../../scripts/scripts.js');
        await flush();
      });

      expect(document.querySelector('main a').hasAttribute('href')).toBe(false);
      expect(document.querySelector('header a').hasAttribute('href')).toBe(false);
      expect(document.querySelector('footer a').getAttribute('href')).toBe('tel:18007692513');
    } finally {
      if (originalMatchMedia) window.matchMedia = originalMatchMedia;
      else delete window.matchMedia;
    }
  });
});
