import { getMetadata, loadScript } from '../../scripts/aem.js';
import { initEcommerce } from '../../scripts/ecommerce-analytics.js';

jest.mock('../../scripts/aem.js', () => ({
  getMetadata: jest.fn(),
  loadScript: jest.fn(),
}));

jest.mock('../../scripts/ecommerce-analytics.js', () => ({
  initEcommerce: jest.fn(),
}));

describe('DataLayer initialization and GTM startup', () => {
  let initDataLayer;
  let loadGtm;
  let documentListeners;
  let windowListeners;

  beforeEach(async () => {
    jest.clearAllMocks();
    document.head.innerHTML = '';
    document.body.innerHTML = '<main></main>';
    document.documentElement.lang = 'en-CA';
    window.history.replaceState({}, '', '/bank-accounts');
    delete window.dataLayer;
    delete window.rbcDataLayerQueue;
    delete window.rbcDataLayerReady;
    delete window.isErrorPage;
    delete window.errorCode;
    getMetadata.mockImplementation((key) => ({
      lob: 'accounts',
      'page-type': 'overview',
      'content-group': 'bank accounts',
      'business-segment': 'personal',
    }[key]));
    documentListeners = jest.spyOn(document, 'addEventListener');
    windowListeners = jest.spyOn(window, 'addEventListener');
    await jest.isolateModulesAsync(async () => {
      ({ initDataLayer, default: loadGtm } = await import('../../scripts/gtm.js'));
    });
  });

  afterEach(() => {
    documentListeners.mock.calls.forEach(([type, listener, options]) => {
      document.removeEventListener(type, listener, options);
    });
    windowListeners.mock.calls.forEach(([type, listener, options]) => {
      window.removeEventListener(type, listener, options);
    });
    jest.restoreAllMocks();
  });

  test('importing the module does not initialize analytics', () => {
    expect(window.dataLayer).toBeUndefined();
    expect(loadScript).not.toHaveBeenCalled();
    expect(initEcommerce).not.toHaveBeenCalled();
  });

  test('initializes all global context once without starting GTM or tracking', () => {
    initDataLayer();
    initDataLayer();

    expect(window.dataLayer).toEqual([{
      page: {
        lob: 'accounts',
        page_type: 'overview',
        content_group: 'bank accounts',
        security_type: 'public',
        cms_type: 'aem',
        page_language: 'en',
        business_segment: 'personal',
        environment: 'dev',
        last_updated: '20261102',
      },
      user: { user_id: null, user_id_primary: null, user_type: null },
      marketing: {},
      query_params: {},
    }]);
    expect(loadScript).not.toHaveBeenCalled();
    expect(initEcommerce).not.toHaveBeenCalled();
    expect(window.rbcDataLayerReady).toBeUndefined();
    expect(documentListeners.mock.calls.map(([type]) => type)).not.toContain('click');
    expect(windowListeners.mock.calls.map(([type]) => type)).not.toContain('pageshow');
  });

  test('preserves the existing queue and puts context before subsequent consent events', () => {
    const existing = { event: 'existing' };
    const queue = [existing];
    window.dataLayer = queue;
    initDataLayer();
    window.dataLayer.push({ event: 'OneTrustOnConsentUpdated' });
    loadGtm();
    loadGtm();

    expect(window.dataLayer).toBe(queue);
    expect(queue[0]).toBe(existing);
    expect(queue[1].page.cms_type).toBe('aem');
    expect(queue[2]).toEqual({ event: 'OneTrustOnConsentUpdated' });
    expect(queue[3]).toEqual({ 'gtm.start': expect.any(Number), event: 'gtm.js' });
    expect(queue.filter((entry) => entry.page)).toHaveLength(1);
    expect(queue.filter((entry) => entry.event === 'page_view')).toHaveLength(1);
    expect(loadScript).toHaveBeenCalledTimes(1);
    expect(loadScript).toHaveBeenCalledWith(
      'https://www.googletagmanager.com/gtm.js?id=GTM-M9MNZZ9D',
      { async: true },
    );
    expect(initEcommerce).toHaveBeenCalledTimes(1);
  });

  test('initializes user and query context before consent while keeping tracking delayed', () => {
    window.history.replaceState({}, '', '/bank-accounts?utm_source=test&product=chequing');
    const queued = { event: 'tool_start' };
    window.rbcDataLayerQueue = [queued];
    initDataLayer();

    expect(window.dataLayer).toHaveLength(1);
    expect(window.dataLayer[0]).toMatchObject({
      user: { user_id: null, user_id_primary: null, user_type: null },
      marketing: { utm_source: 'test' },
      query_params: { product: 'chequing' },
    });
    expect(window.rbcDataLayerQueue).toEqual([queued]);
    window.dataLayer.push({ event: 'OneTrustOnConsentUpdated' });

    loadGtm();

    expect(window.dataLayer[1].event).toBe('OneTrustOnConsentUpdated');
    expect(window.dataLayer[2].event).toBe('gtm.js');
    expect(window.dataLayer[3]).toBe(queued);
    expect(window.dataLayer.filter((entry) => entry.user)).toHaveLength(1);
    expect(window.rbcDataLayerQueue).toEqual([]);
    expect(window.rbcDataLayerReady).toBe(true);
    expect(documentListeners.mock.calls.map(([type]) => type)).toEqual(
      expect.arrayContaining(['click', 'auxclick']),
    );
    expect(windowListeners.mock.calls.map(([type]) => type)).toContain('pageshow');
  });

  test('separates marketing from remaining query parameters and excludes transport parameters', () => {
    window.history.replaceState({}, '', '/bank-accounts?utm_source=email&utm_medium=newsletter'
      + '&utm_campaign=fall&utm_content=hero&utm_term=accounts&utm_dc=dc&utm_custom=custom'
      + '&dclid=double&msclkid=microsoft&fbclid=facebook&fcclickid=fc'
      + '&product=chequing&empty=&_ga=tracking&_ot=handoff#offers');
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
    jest.useFakeTimers().setSystemTime(new Date('2030-01-01T00:00:00Z'));
    try {
      initDataLayer();
      expect(window.dataLayer[0].page).toMatchObject({
        page_language: 'fr',
        last_updated: '20261102',
      });
    } finally {
      jest.useRealTimers();
    }
  });

  test('retains the account selector page overrides and suppresses its generic page view', () => {
    document.querySelector('main').innerHTML = '<div class="account-selector"></div>';
    initDataLayer();
    loadGtm();

    expect(window.dataLayer[0].page).toMatchObject({
      lob: 'accounts',
      page_type: 'tools & calculators',
      content_group: 'chequing accounts : account selector tool',
      business_segment: 'personal',
    });
    expect(window.dataLayer.some((entry) => entry.event === 'page_view')).toBe(false);
  });

  test('can start GTM directly without omitting page context', () => {
    loadGtm();

    expect(window.dataLayer[0].page.cms_type).toBe('aem');
    expect(window.dataLayer[1].event).toBe('gtm.js');
  });
});
