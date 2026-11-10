import { loadScript } from '../../scripts/aem.js';
import { initEcommerce } from '../../scripts/ecommerce-analytics.js';

jest.mock('../../scripts/aem.js', () => ({
  loadScript: jest.fn(),
}));
jest.mock('../../scripts/ecommerce-analytics.js', () => ({
  initEcommerce: jest.fn(),
}));

describe('delayed GTM startup', () => {
  let loadGtm;
  let context;
  let documentListeners;
  let windowListeners;

  beforeEach(async () => {
    jest.clearAllMocks();
    document.head.innerHTML = '';
    document.body.innerHTML = '<main></main>';
    window.history.replaceState({}, '', '/bank-accounts');
    context = {
      page: { cms_type: 'aem', last_updated: '20261103' },
      user: { user_id: null, user_id_primary: null, user_type: null },
      marketing: { utm_source: 'test' },
      query_params: { product: 'chequing' },
    };
    window.dataLayer = [context];
    delete window.rbcDataLayerQueue;
    delete window.rbcDataLayerReady;
    documentListeners = jest.spyOn(document, 'addEventListener');
    windowListeners = jest.spyOn(window, 'addEventListener');
    await jest.isolateModulesAsync(async () => {
      ({ default: loadGtm } = await import('../../scripts/gtm.js'));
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

  test('importing the module does not initialize analytics or replace context', () => {
    expect(window.dataLayer).toEqual([context]);
    expect(loadScript).not.toHaveBeenCalled();
    expect(initEcommerce).not.toHaveBeenCalled();
  });

  test('preserves context and consent events and starts the v7 container only once', () => {
    const queue = window.dataLayer;
    queue.push({ event: 'OneTrustOnConsentUpdated' });
    loadGtm();
    loadGtm();

    expect(window.dataLayer).toBe(queue);
    expect(queue[0]).toBe(context);
    expect(queue[1]).toEqual({ event: 'OneTrustOnConsentUpdated' });
    expect(queue[2]).toEqual({ 'gtm.start': expect.any(Number), event: 'gtm.js' });
    expect(queue.filter((entry) => entry.page)).toHaveLength(1);
    expect(queue.filter((entry) => entry.event === 'page_view')).toHaveLength(1);
    expect(loadScript).toHaveBeenCalledTimes(1);
    expect(loadScript).toHaveBeenCalledWith(
      'https://www.googletagmanager.com/gtm.js?id=GTM-M9MNZZ9D',
      { async: true },
    );
    expect(initEcommerce).toHaveBeenCalledTimes(1);
  });

  test('flushes selector events in order and enables tracking only on startup', () => {
    const queued = [
      { event: 'page_view', page_location: '/selector/monthly_transaction_count' },
      { event: 'tool_start', step_name: 'monthly_transaction_count' },
    ];
    window.rbcDataLayerQueue = [...queued];
    expect(window.rbcDataLayerReady).toBeUndefined();
    expect(documentListeners.mock.calls.map(([type]) => type)).not.toContain('click');
    loadGtm();

    expect(window.dataLayer.slice(2, 4)).toEqual(queued);
    expect(window.dataLayer.filter((entry) => entry.user)).toHaveLength(1);
    expect(window.rbcDataLayerQueue).toEqual([]);
    expect(window.rbcDataLayerReady).toBe(true);
    expect(documentListeners.mock.calls.map(([type]) => type)).toEqual(
      expect.arrayContaining(['click', 'auxclick']),
    );
    expect(windowListeners.mock.calls.map(([type]) => type)).toContain('pageshow');
  });

  test('preserves queued selector events without adding a generic pageview', () => {
    document.querySelector('main').innerHTML = '<div class="account-selector"></div>';
    const queued = [
      { event: 'page_view', page_location: '/monthly_transaction_count' },
      { event: 'tool_start', tool_name: 'account selector tool', step_name: 'monthly_transaction_count' },
      {
        event: 'tool_navigate', tool_name: 'account selector tool', step_name: 'monthly_transaction_count', navigation_type: 'continue', target_step_name: 'monthly_non_rbc_atm_usage',
      },
      { event: 'page_view', page_location: '/monthly_non_rbc_atm_usage' },
      { event: 'tool_progress', tool_name: 'account selector tool', step_name: 'monthly_non_rbc_atm_usage' },
    ];
    window.rbcDataLayerQueue = [...queued];
    loadGtm();

    expect(window.dataLayer[0]).toBe(context);
    expect(window.dataLayer.slice(2)).toEqual(queued);
    expect(window.dataLayer.filter((entry) => entry.event === 'page_view')).toHaveLength(2);
    expect(window.rbcDataLayerQueue).toEqual([]);
    expect(window.rbcDataLayerReady).toBe(true);
  });
});
