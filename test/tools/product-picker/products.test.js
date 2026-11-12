import {
  catalogOrigin, languageForPath, loadProducts, matchingItems, normalizeProduct, offerValue,
  productURL, siteOrigin,
} from '../../../tools/product-picker/products.js';

describe('DA site context', () => {
  test.each([
    [{ org: 'aemsites', repo: 'rbc' }, 'https://main--rbc--aemsites.aem.live'],
    [{ org: 'royal-bank', repo: 'banking' }, 'https://main--banking--royal-bank.aem.live'],
  ])('uses the editor site for product links: %j', (context, origin) => {
    expect(siteOrigin(context)).toBe(origin);
    expect(productURL('/fr/products/advantage-banking', siteOrigin(context)))
      .toBe(`${origin}/fr/products/advantage-banking`);
    expect(catalogOrigin(context)).toBe(origin.replace('.aem.live', '.preview.da.live'));
  });

  test.each([
    undefined,
    {},
    { org: 'royal-bank' },
    { org: 'royal-bank', repo: 'banking/other' },
    { org: 'royal-bank.evil.test', repo: 'banking' },
  ])('rejects missing or invalid context rather than using the host catalog: %j', (context) => {
    expect(() => siteOrigin(context)).toThrow('valid DA organization and site');
    expect(() => catalogOrigin(context)).toThrow('valid DA organization and site');
  });

  test.each([
    '/products/../other', '//other.test/products/account', 'https://other.test/products/account',
    '/sc/products/../other', '/tc/products/./account', '/sc/products//account',
    '/tc/products/account/', '/es/products/account',
  ])(
    'preserves product-path validation: %s',
    (path) => {
      expect(() => productURL(path, siteOrigin({ org: 'royal-bank', repo: 'banking' })))
        .toThrow('Invalid product path.');
    },
  );
});

describe('product languages', () => {
  const paths = [
    ['/products/account', 'en'],
    ['/fr/products/account', 'fr'],
    ['/sc/products/account', 'sc'],
    ['/tc/products/account', 'tc'],
  ];
  const rows = paths.map(([path, language]) => ({
    path,
    name: `${language} account`,
    offerName: `${language} offer`,
    offerId: `${language}-offer`,
    sortOrder: ['sc', 'tc'].includes(language) ? 10 : '10',
  }));

  afterEach(() => jest.restoreAllMocks());

  test.each(paths)('preserves %s for product links and product/offer filtering', (path, language) => {
    const products = rows.map(normalizeProduct);
    expect(languageForPath(path)).toBe(language);
    expect(normalizeProduct(rows.find((row) => row.path === path)).language).toBe(language);
    expect(productURL(path, 'https://main--rbc--aemsites.aem.live'))
      .toBe(`https://main--rbc--aemsites.aem.live${path}`);
    expect(matchingItems(products, { language }).map((item) => item.product.path)).toEqual([path]);
    expect(matchingItems(products, { language, mode: 'offers' }).map((item) => offerValue(item.offer)))
      .toEqual([`${language} offer:${language}-offer`]);
  });

  test.each([
    ['sc', 'zh-Hans'],
    ['tc', 'zh-Hant'],
  ])('sorts %s products using the %s locale', (language, locale) => {
    const compare = jest.spyOn(String.prototype, 'localeCompare');
    const products = [
      normalizeProduct({ path: `/${language}/products/one`, name: 'One' }),
      normalizeProduct({ path: `/${language}/products/two`, name: 'Two' }),
    ];
    expect(matchingItems(products, { language })).toHaveLength(2);
    expect(compare).toHaveBeenCalledWith(expect.any(String), locale);
  });

  test('loads all four language paths without skipped-record warnings', async () => {
    const fetcher = jest.fn().mockResolvedValue({
      ok: true, json: async () => ({ data: rows }),
    });
    const { products, warnings } = await loadProducts('https://main--rbc--aemsites.aem.live', fetcher);
    expect(products.map((product) => product.language)).toEqual(['en', 'fr', 'sc', 'tc']);
    expect(warnings).toEqual([]);
  });

  test.each([0, 10, 22])('accepts numeric sortOrder %s without losing sort priority', (sortOrder) => {
    const product = normalizeProduct({ path: '/sc/products/account', sortOrder });
    expect(product.sortOrder).toBe(String(sortOrder));
    const items = matchingItems([
      product,
      normalizeProduct({ path: '/sc/products/first', sortOrder: -1 }),
    ], { language: 'sc' });
    expect(items.map((item) => item.product.path)).toEqual([
      '/sc/products/first', '/sc/products/account',
    ]);
  });

  test.each([NaN, Infinity, -Infinity])('rejects non-finite numeric sortOrder %s', (sortOrder) => {
    expect(() => normalizeProduct({ path: '/tc/products/account', sortOrder })).toThrow('finite');
  });
});

test.each([
  ['Promotion\nname', 'promo'],
  ['Promotion', 'promo\rid'],
])('rejects multiline promotion metadata (%j, %j)', (offerName, offerId) => {
  expect(() => offerValue({ offerName, offerId })).toThrow('single line');
});

test('leaves out offers past their end date', () => {
  jest.useFakeTimers({ now: new Date('2026-10-29T03:30:00Z') });
  const row = {
    path: '/products/advantage-banking', offerName: 'Welcome offer', offerId: 'welcome',
  };
  expect(normalizeProduct({ ...row, offerEndDate: '2026-10-27' }).offers).toEqual([]);
  expect(normalizeProduct({ ...row, offerEndDate: '2026-10-28' }).offers).toHaveLength(1);
  jest.useRealTimers();
});

test('loads every index page from the editor site and preserves offer insertion values', async () => {
  const origin = catalogOrigin({ org: 'royal-bank', repo: 'banking' });
  const row = {
    path: '/products/advantage-banking',
    name: 'Advantage Banking',
    offerName: 'Welcome offer',
    offerId: 'welcome',
  };
  const fetcher = jest.fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ total: 2, offset: 0, data: [row] }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ total: 2, offset: 1, data: [{ ...row, path: '/fr/products/advantage-banking' }] }),
    });
  const { signal } = new AbortController();
  const { products, warnings } = await loadProducts(origin, fetcher, signal);
  expect(fetcher.mock.calls).toEqual([
    [`${origin}/products/query-index.json`, { signal, cache: 'no-store' }],
    [`${origin}/products/query-index.json?offset=1`, { signal, cache: 'no-store' }],
  ]);
  expect(products).toHaveLength(2);
  expect(warnings).toEqual([]);
  expect(products[1].language).toBe('fr');
  expect(offerValue(products[0].offers[0])).toBe('Welcome offer:welcome');
  expect(normalizeProduct(row).path).toBe(row.path);
});

test('preserves the product-specific apply button label from the index', () => {
  const product = normalizeProduct({
    path: '/fr/products/high-interest-savings',
    applyButtonLabel: 'Ouvrir un compte',
  });
  expect(product.applyButtonLabel).toBe('Ouvrir un compte');
});
