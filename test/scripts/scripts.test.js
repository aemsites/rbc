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
      expect(global.fetch).toHaveBeenCalledWith('/ca/pzn-config.json');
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

  test.each([
    '/bank-accounts/savings-accounts',
    '/fr/comptes-bancaires/comptes-depargne',
  ])('scrolls an initial section-tab deep link after sections load on %s', async (path) => {
    window.history.replaceState({}, '', `${path}#foreign`);
    document.querySelector('main').innerHTML = `
      <div class="tabs sections">
        <a role="tab" aria-selected="false" href="#canadian"></a>
        <a role="tab" aria-selected="true" href="#foreign"></a>
      </div>`;
    const tab = document.querySelector('[href="#foreign"]');
    tab.scrollIntoView = jest.fn();
    loadSections.mockImplementationOnce(() => {
      expect(tab.scrollIntoView).not.toHaveBeenCalled();
      return Promise.resolve();
    });

    await jest.isolateModulesAsync(async () => {
      await import('../../scripts/scripts.js');
      await flush();
    });

    expect(tab.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start', inline: 'nearest' });
    expect(tab.scrollIntoView).toHaveBeenCalledTimes(1);
    window.history.replaceState({}, '', `${path}#canadian`);
    window.dispatchEvent(new Event('hashchange'));
    expect(tab.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  test.each([
    [false, 'smooth'],
    [true, 'instant'],
  ])('scrolls the containing section for a tab deep link with reduced motion %s', async (reducedMotion, behavior) => {
    window.history.replaceState({}, '', '/bank-accounts/savings-accounts#foreign');
    document.querySelector('main').innerHTML = `
      <div class="section sticky-title"><div><h1>Savings Accounts</h1></div></div>
      <div class="section tabs-container">
        <div class="tabs sections">
          <a role="tab" aria-selected="true" href="#foreign"></a>
        </div>
      </div>`;
    const section = document.querySelector('.tabs-container');
    const tab = document.querySelector('[href="#foreign"]');
    section.scrollIntoView = jest.fn();
    tab.scrollIntoView = jest.fn();
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = jest.fn((query) => ({
      matches: query === '(prefers-reduced-motion: reduce)' && reducedMotion,
      addEventListener: jest.fn(),
    }));

    try {
      await jest.isolateModulesAsync(async () => {
        await import('../../scripts/scripts.js');
        await flush();
      });

      expect(section.scrollIntoView).toHaveBeenCalledWith({ behavior, block: 'start' });
      expect(tab.scrollIntoView).not.toHaveBeenCalled();
    } finally {
      if (originalMatchMedia) window.matchMedia = originalMatchMedia;
      else delete window.matchMedia;
    }
  });

  test('preserves an existing anchor target even when a section tab has the same hash', async () => {
    window.history.replaceState({}, '', '/bank-accounts#foreign');
    document.querySelector('main').innerHTML = `
      <div id="foreign"></div>
      <div class="tabs sections"><a role="tab" aria-selected="true" href="#foreign"></a></div>`;
    const target = document.getElementById('foreign');
    const tab = document.querySelector('[href="#foreign"]');
    target.scrollIntoView = jest.fn();
    tab.scrollIntoView = jest.fn();

    await jest.isolateModulesAsync(async () => {
      await import('../../scripts/scripts.js');
      await flush();
    });

    expect(target.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(tab.scrollIntoView).not.toHaveBeenCalled();
  });

  test.each(['', '#unrelated'])('does not scroll a tab for unmatched initial hash %s', async (hash) => {
    window.history.replaceState({}, '', `/bank-accounts${hash}`);
    document.querySelector('main').innerHTML = `
      <div class="tabs sections"><a role="tab" aria-selected="true" href="#foreign"></a></div>`;
    const tab = document.querySelector('[href="#foreign"]');
    tab.scrollIntoView = jest.fn();

    await jest.isolateModulesAsync(async () => {
      await import('../../scripts/scripts.js');
      await flush();
    });

    expect(tab.scrollIntoView).not.toHaveBeenCalled();
  });

  test('does not scroll a matching section tab that is not selected', async () => {
    window.history.replaceState({}, '', '/bank-accounts#foreign');
    document.querySelector('main').innerHTML = `
      <div class="tabs sections"><a role="tab" aria-selected="false" href="#foreign"></a></div>`;
    const tab = document.querySelector('[href="#foreign"]');
    tab.scrollIntoView = jest.fn();

    await jest.isolateModulesAsync(async () => {
      await import('../../scripts/scripts.js');
      await flush();
    });

    expect(tab.scrollIntoView).not.toHaveBeenCalled();
  });

  test('does not scroll a tab when the hash changes during page loading', async () => {
    window.history.replaceState({}, '', '/bank-accounts');
    document.querySelector('main').innerHTML = `
      <div class="tabs sections"><a role="tab" aria-selected="true" href="#foreign"></a></div>`;
    const tab = document.querySelector('[href="#foreign"]');
    tab.scrollIntoView = jest.fn();
    loadSections.mockImplementationOnce(() => {
      window.history.replaceState({}, '', '/bank-accounts#foreign');
      return Promise.resolve();
    });

    await jest.isolateModulesAsync(async () => {
      await import('../../scripts/scripts.js');
      await flush();
    });

    expect(tab.scrollIntoView).not.toHaveBeenCalled();
  });

  test.each([
    ['', 'linear-gradient(266deg, #C3E2FA 35.68%, #003168 100.24%)', ''],
    ['linear-gradient(0deg, #C3E2FA -10.6%, #003168 52.81%)', '', 'linear-gradient(0deg, #C3E2FA -10.6%, #003168 52.81%)'],
  ])('section background with mobile background "%s"', async (mobile, inline, mobileVar) => {
    const desktop = 'linear-gradient(266deg, #C3E2FA 35.68%, #003168 100.24%)';
    const attrs = `data-background="${desktop}"${mobile ? ` data-background-mobile="${mobile}"` : ''}`;
    document.querySelector('main').innerHTML = `<div class="section" ${attrs}></div>`;
    await jest.isolateModulesAsync(async () => {
      await import('../../scripts/scripts.js');
      await flush();
    });
    const section = document.querySelector('main .section');
    expect(section.style.background.replace(/\s/g, '')).toBe(inline.replace(/\s/g, ''));
    expect(section.style.getPropertyValue('--section-background-mobile')).toBe(mobileVar);
    expect(section.style.getPropertyValue('--section-background')).toBe(mobile ? desktop : '');
    expect(section.classList.contains('colored-background')).toBe(true);
  });

  test('leaves cross-page history scroll restoration to the browser', async () => {
    window.history.replaceState({}, '', '/bank-accounts#foreign');
    document.querySelector('main').innerHTML = `
      <div class="tabs sections"><a role="tab" aria-selected="true" href="#foreign"></a></div>`;
    const tab = document.querySelector('[href="#foreign"]');
    tab.scrollIntoView = jest.fn();
    const original = Object.getOwnPropertyDescriptor(window.performance, 'getEntriesByType');
    Object.defineProperty(window.performance, 'getEntriesByType', {
      configurable: true,
      value: () => [{ type: 'back_forward' }],
    });

    try {
      await jest.isolateModulesAsync(async () => {
        await import('../../scripts/scripts.js');
        await flush();
      });
      expect(tab.scrollIntoView).not.toHaveBeenCalled();
    } finally {
      if (original) Object.defineProperty(window.performance, 'getEntriesByType', original);
      else delete window.performance.getEntriesByType;
    }
  });
});

describe('section tab deep links', () => {
  const sections = `
    <div class="section" data-tab="default, new-to-rbc"><h2>Default hero</h2></div>
    <div class="section" data-tab="new-to-canada"><h2>Newcomer hero</h2></div>
    <div class="section"><h2>Always shown</h2></div>`;

  afterEach(() => {
    window.history.replaceState({}, '', '/');
    document.documentElement.classList.remove('tab-js');
  });

  test.each([
    ['#new-to-canada', [true, false], true],
    ['#unrelated', [false, false], false],
    ['', [false, false], false],
  ])('hash %s pre-selects matching tab sections', async (hash, hidden, tabJs) => {
    window.history.replaceState({}, '', `/bank-accounts${hash}`);
    document.body.innerHTML = `<header></header><main>${sections}</main><footer></footer>`;
    await jest.isolateModulesAsync(async () => {
      await import('../../scripts/scripts.js');
      await flush();
    });
    const tabbed = [...document.querySelectorAll('main > .section[data-tab]')];
    expect(tabbed.map((s) => s.classList.contains('tab-hidden'))).toEqual(hidden);
    expect(document.querySelector('main > .section:not([data-tab])').classList.contains('tab-hidden')).toBe(false);
    expect(document.documentElement.classList.contains('tab-js')).toBe(tabJs);
  });
});
