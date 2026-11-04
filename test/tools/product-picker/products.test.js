import {
  catalogOrigin, loadProducts, normalizeProduct, offerValue, productURL, siteOrigin,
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

  test.each(['/products/../other', '//other.test/products/account', 'https://other.test/products/account'])(
    'preserves product-path validation: %s',
    (path) => {
      expect(() => productURL(path, siteOrigin({ org: 'royal-bank', repo: 'banking' })))
        .toThrow('Invalid product path.');
    },
  );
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
