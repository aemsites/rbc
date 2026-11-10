import { getMetadata, loadSection } from '../../scripts/aem.js';

jest.mock('../../scripts/aem.js', () => ({
  getMetadata: jest.fn(),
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
jest.mock('../../scripts/gtm.js', () => {
  throw new Error('Context initialization must not load GTM.');
});
jest.mock('../../scripts/ecommerce-analytics.js', () => {
  throw new Error('Context initialization must not load eCommerce tracking.');
});
jest.mock('../../scripts/consent-check.js', () => {
  throw new Error('Context initialization must not start consent.');
});

const flush = () => new Promise((resolve) => { jest.requireActual('timers').setImmediate(resolve); });

describe('inline DataLayer initialization', () => {
  let initDataLayer;
  let documentListeners;

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    document.head.innerHTML = '';
    document.body.innerHTML = '<header></header><main></main><footer></footer>';
    window.history.replaceState({}, '', '/bank-accounts?martech=off');
    delete window.dataLayer;
    delete window.rbcDataLayerQueue;
    delete window.rbcDataLayerReady;
    delete window.isErrorPage;
    delete window.errorCode;
    getMetadata.mockImplementation((key) => ({
      lob: 'accounts',
      'page-type': 'products',
      'content-group': 'bank accounts',
      'business-segment': 'personal',
    }[key]));
    documentListeners = jest.spyOn(document, 'addEventListener');
    await jest.isolateModulesAsync(async () => {
      ({ initDataLayer } = await import('../../scripts/scripts.js'));
      await flush();
    });
    window.history.replaceState({}, '', '/bank-accounts');
  });

  afterEach(() => {
    documentListeners.mock.calls.forEach(([type, listener, options]) => {
      document.removeEventListener(type, listener, options);
    });
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('initializes all context once without importing GTM/eCommerce or starting tracking', () => {
    expect(window.dataLayer).toBeUndefined();
    const listenerCount = documentListeners.mock.calls.length;
    initDataLayer();
    initDataLayer();

    expect(window.dataLayer).toEqual([{
      page: {
        lob: 'accounts',
        page_type: 'products',
        content_group: 'bank accounts',
        security_type: 'public',
        cms_type: 'aem',
        page_language: 'en',
        business_segment: 'personal',
        environment: 'dev',
        last_updated: '20261103',
      },
      user: { user_id: null, user_id_primary: null, user_type: null },
      marketing: {},
      query_params: {},
    }]);
    expect(window.rbcDataLayerReady).toBeUndefined();
    expect(documentListeners).toHaveBeenCalledTimes(listenerCount);
  });

  test('preserves the existing queue and appends context only once', () => {
    const existing = { event: 'existing' };
    const queue = [existing];
    window.dataLayer = queue;
    const selectorQueue = [{ event: 'tool_start' }];
    window.rbcDataLayerQueue = selectorQueue;
    initDataLayer();
    initDataLayer();

    expect(window.dataLayer).toBe(queue);
    expect(queue).toEqual([existing, expect.objectContaining({ page: expect.any(Object) })]);
    expect(window.rbcDataLayerQueue).toBe(selectorQueue);
    expect(selectorQueue).toEqual([{ event: 'tool_start' }]);
  });

  test('separates marketing from remaining query parameters and excludes transport parameters', () => {
    window.history.replaceState({}, '', '/bank-accounts?utm_source=email&utm_medium=newsletter'
      + '&utm_campaign=fall&utm_content=hero&utm_term=accounts&utm_dc=dc&utm_custom=custom'
      + '&dclid=double&msclkid=microsoft&fbclid=facebook&fcclickid=fc'
      + '&product=chequing&empty=&utm_empty=&_ga=tracking&_ot=handoff#offers');
    initDataLayer();

    expect(window.dataLayer[0].marketing).toEqual({
      utm_source: 'email',
      utm_medium: 'newsletter',
      utm_campaign: 'fall',
      utm_content: 'hero',
      utm_term: 'accounts',
      utm_dc: 'dc',
      utm_custom: 'custom',
      dclid: 'double',
      msclkid: 'microsoft',
      fbclid: 'facebook',
      fcclickid: 'fc',
    });
    expect(window.dataLayer[0].query_params).toEqual({ product: 'chequing', empty: '' });
  });

  test('uses the content language and a fixed analytics-change date', () => {
    document.documentElement.lang = 'fr-CA';
    jest.setSystemTime(new Date('2030-01-01T00:00:00Z'));
    initDataLayer();

    expect(window.dataLayer[0].page).toMatchObject({
      page_language: 'fr',
      last_updated: '20261103',
    });
  });

  test.each(['', 'short', 'slider'])('uses authored page metadata for selector variant "%s"', (variant) => {
    document.querySelector('main').innerHTML = `<div class="account-selector ${variant}"></div>`;
    getMetadata.mockImplementation((key) => ({
      lob: 'authored lob',
      'page-type': 'authored page type',
      'content-group': 'authored content group',
      'business-segment': 'authored business segment',
    }[key]));
    initDataLayer();

    expect(window.dataLayer[0].page).toMatchObject({
      lob: 'authored lob',
      page_type: 'authored page type',
      content_group: 'authored content group',
      business_segment: 'authored business segment',
    });
  });

  test('does not synthesize missing page metadata for the full account selector', () => {
    document.querySelector('main').innerHTML = '<div class="account-selector"></div>';
    getMetadata.mockReturnValue('');
    initDataLayer();

    expect(window.dataLayer[0].page).not.toHaveProperty('lob');
    expect(window.dataLayer[0].page).not.toHaveProperty('page_type');
    expect(window.dataLayer[0].page).not.toHaveProperty('content_group');
    expect(window.dataLayer[0].page).not.toHaveProperty('business_segment');
  });

  test('includes error context without inventing missing page metadata', () => {
    getMetadata.mockReturnValue('');
    window.isErrorPage = true;
    window.errorCode = 404;
    initDataLayer();

    expect(window.dataLayer[0].page.error_code).toBe(404);
    expect(window.dataLayer[0].page).not.toHaveProperty('lob');
    expect(window.dataLayer[0].page).not.toHaveProperty('page_type');
    expect(window.dataLayer[0].page).not.toHaveProperty('content_group');
  });

  test('page startup completed without any tracking dependencies', () => {
    expect(loadSection).toHaveBeenCalled();
    expect(window.dataLayer).toBeUndefined();
  });
});
