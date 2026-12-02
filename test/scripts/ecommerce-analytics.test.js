describe('v7 eCommerce event contract', () => {
  let analytics;
  let documentListeners;
  let windowListeners;
  let intersection;
  let mutationObservers;
  const product = {
    productCode: '004',
    name: 'RBC Signature No Limit Banking',
    category: 'chequing',
    productPage: '/bank-accounts/chequing-accounts/signature-no-limit-banking',
    applyUrl: '/apply/signature',
  };
  const promotion = { id: 'pba_ppq_westjet_20260602', name: 'FY26 Q3 PBA PPQ WestJet Campaign' };
  const events = () => window.dataLayer.filter((entry) => entry.event);
  const bounds = (element, left = 0) => {
    element.getBoundingClientRect = jest.fn(() => ({
      left, top: 0, right: left + 100, bottom: 100, width: 100, height: 100,
    }));
  };

  beforeEach(() => {
    jest.useFakeTimers();
    window.dataLayer = [];
    document.body.innerHTML = '<main><div class="section"><h2>Our accounts</h2>'
      + '<div class="cards block" data-block-name="cards">'
      + `<div class="product"><a href="${product.productPage}">View Account Details</a>`
      + `<a href="${product.applyUrl}">Open this Account</a></div>`
      + '<div class="promotion"><a href="/offer">See offer</a></div>'
      + '</div></div></main>';
    jest.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    jest.replaceProperty(window, 'innerWidth', 1024);
    jest.replaceProperty(window, 'innerHeight', 768);
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    intersection = undefined;
    mutationObservers = [];
    const NativeMutationObserver = window.MutationObserver;
    jest.spyOn(window, 'MutationObserver').mockImplementation((callback) => {
      const observer = new NativeMutationObserver(callback);
      mutationObservers.push(observer);
      return observer;
    });
    window.IntersectionObserver = jest.fn((callback) => {
      intersection = callback;
      return { observe: jest.fn(), unobserve: jest.fn(), disconnect: jest.fn() };
    });
    documentListeners = jest.spyOn(document, 'addEventListener');
    windowListeners = jest.spyOn(window, 'addEventListener');
    jest.isolateModules(() => {
      // Omit the extension to bypass the block tests' analytics module mock.
      analytics = jest.requireActual('../../scripts/ecommerce-analytics');
    });
    bounds(document.querySelector('.cards'));
    bounds(document.querySelector('.product'));
    bounds(document.querySelector('.promotion'));
  });

  afterEach(() => {
    mutationObservers.forEach((observer) => observer.disconnect());
    documentListeners.mock.calls.forEach(([type, listener, options]) => {
      document.removeEventListener(type, listener, options);
    });
    windowListeners.mock.calls.forEach(([type, listener, options]) => {
      window.removeEventListener(type, listener, options);
    });
    delete window.IntersectionObserver;
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('reads a section\'s promo metadata as name:id, null without it, undefined when malformed', () => {
    const section = (data) => {
      const el = document.createElement('div');
      Object.assign(el.dataset, data);
      return el;
    };
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(analytics.sectionPromotion(section({ promo: 'FY27 Q1 Campaign:accounts_slider_1' })))
      .toEqual({ name: 'FY27 Q1 Campaign', id: 'accounts_slider_1' });
    expect(analytics.sectionPromotion(section({}))).toBeNull();
    expect(analytics.sectionPromotion(section({ promo: 'no-separator' }))).toBeUndefined();
    expect(analytics.sectionPromotion(section({ promo: 'a:1', offer: 'b:2' }))).toBeUndefined();
  });

  test('emits promotion_view only after more than half is visible for a continuous second', () => {
    const element = document.querySelector('.promotion');
    analytics.trackPromotion(element, promotion, element.querySelector('a'));
    bounds(element, 974);
    analytics.initEcommerce();
    jest.advanceTimersByTime(1000);
    expect(events()).toEqual([]);

    bounds(element);
    intersection([{ target: element, isIntersecting: true, intersectionRatio: 1 }]);
    jest.advanceTimersByTime(600);
    bounds(element, 974);
    intersection([{ target: element, isIntersecting: true, intersectionRatio: 0.5 }]);
    bounds(element);
    intersection([{ target: element, isIntersecting: true, intersectionRatio: 1 }]);
    jest.advanceTimersByTime(999);
    expect(events()).toEqual([]);
    jest.advanceTimersByTime(1);

    expect(events()).toEqual([{
      event: 'promotion_view',
      iab_compliant: true,
      promotion: {
        ...promotion,
        category: 'html',
        context: { section: 'cards', creative_url: null },
      },
    }]);
    expect(window.dataLayer[0]).toEqual({
      promotion: null, products: null, product_list_name: null,
    });
    jest.advanceTimersByTime(1000);
    expect(events()).toHaveLength(1);
  });

  test.each([['click', 0], ['auxclick', 1]])('emits promotion_select for %s', (type, button) => {
    const element = document.querySelector('.promotion');
    const link = element.querySelector('a');
    analytics.trackPromotion(element, promotion, link);
    analytics.initEcommerce();
    link.addEventListener(type, (event) => event.preventDefault());
    link.dispatchEvent(new MouseEvent(type, { bubbles: true, button }));

    expect(events()).toEqual([expect.objectContaining({
      event: 'promotion_select',
      iab_compliant: false,
      promotion: expect.objectContaining(promotion),
    })]);
  });

  test('emits product_view with the existing product-detail payload', () => {
    analytics.trackProduct(document.querySelector('.product'), product, { detail: true });
    analytics.initEcommerce();

    expect(events()).toEqual([{
      event: 'product_view',
      iab_compliant: false,
      products: [{
        id: '004',
        name: product.name,
        category: 'chequing',
        context: { index: 0, section: 'cards' },
      }],
    }]);
  });

  test('emits product_list_view without changing list payloads or viewability timing', () => {
    const list = document.querySelector('.cards');
    analytics.trackProduct(document.querySelector('.product'), product, { list });
    analytics.initEcommerce();
    jest.advanceTimersByTime(999);
    expect(events()).toEqual([]);
    jest.advanceTimersByTime(1);

    expect(events()).toEqual([{
      event: 'product_list_view',
      iab_compliant: true,
      product_list_name: 'Our accounts',
      products: [{
        id: '004',
        name: product.name,
        category: 'chequing',
        context: { index: 0, section: 'cards' },
      }],
    }]);
  });

  test.each([
    ['click', 0, 'productPage', 'product_select'],
    ['auxclick', 1, 'productPage', 'product_select'],
    ['click', 0, 'applyUrl', 'product_funnel_select'],
    ['auxclick', 1, 'applyUrl', 'product_funnel_select'],
  ])('emits %s/%i for %s as %s', (type, button, key, eventName) => {
    const element = document.querySelector('.product');
    analytics.trackProduct(element, product, { list: document.querySelector('.cards') });
    analytics.initEcommerce();
    const link = element.querySelector(`a[href="${product[key]}"]`);
    link.addEventListener(type, (event) => event.preventDefault());
    link.dispatchEvent(new MouseEvent(type, { bubbles: true, button }));

    expect(events()).toEqual([expect.objectContaining({
      event: eventName,
      iab_compliant: false,
      product_list_name: 'Our accounts',
      products: [expect.objectContaining({ id: '004' })],
    })]);
    expect(window.dataLayer[0]).toEqual({
      promotion: null, products: null, product_list_name: null,
    });
  });
});
