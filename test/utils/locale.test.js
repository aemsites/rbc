import { getMetadata } from '../../scripts/aem.js';
import { chromeRoot, localeRoot, marketRoot } from '../../utils/locale.js';

describe('locale roots', () => {
  beforeEach(() => {
    getMetadata.mockReset();
    document.documentElement.lang = '';
  });

  test.each([
    ['/ca/en/personal/bank-accounts', '/ca/en', '/ca'],
    ['/ca/fr/personal', '/ca/fr', '/ca'],
    ['/ca/zh-hans/personal/new-to-canada', '/ca/zh-hans', '/ca'],
    ['/us/en', '/us/en', '/us'],
  ])('%s is in %s, market %s', (pathname, locale, market) => {
    getMetadata.mockReturnValue('fr-CA');
    expect(localeRoot(pathname)).toBe(locale);
    expect(marketRoot(pathname)).toBe(market);
  });

  test.each([
    ['fr-CA', '/ca/fr'],
    ['zh-Hant', '/ca/zh-hant'],
    [null, '/ca/en'],
  ])('pages outside a market use lang %s', (lang, locale) => {
    getMetadata.mockReturnValue(lang);
    expect(localeRoot('/drafts/eric/fr/offres')).toBe(locale);
    expect(marketRoot('/tools/card-builder/preview.html')).toBe('/ca');
  });

  test.each([
    ['/ca/fr/personal', '/ca/fr'],
    ['/ca/zh-hans/personal/new-to-canada', '/ca/en'],
    ['/ca/zh-hant/personal/new-to-canada', '/ca/en'],
  ])('%s takes its nav and footer from %s', (pathname, root) => {
    expect(chromeRoot(pathname)).toBe(root);
  });

  test('falls back to the document language without lang metadata', () => {
    document.documentElement.lang = 'zh-Hans';
    expect(localeRoot('/docs/style-guide')).toBe('/ca/zh-hans');
  });
});
