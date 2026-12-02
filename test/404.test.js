import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const html = readFileSync(resolve(__dirname, '../404.html'), 'utf8');
const setup = [...html.matchAll(/<script nonce="aem" type="module">([\s\S]*?)<\/script>/g)]
  .map((m) => m[1])
  .find((code) => code.includes("'more-nav'"));

function render(path) {
  window.history.replaceState({}, '', path);
  document.head.innerHTML = '';
  document.title = '';
  document.body.innerHTML = '<main><div><div class="fragment"><div><div><a href="/ca/en/fragments/404">/ca/en/fragments/404</a></div></div></div></div></main>';
  // eslint-disable-next-line no-new-func
  new Function(setup)();
  return Object.fromEntries([...document.head.querySelectorAll('meta[name]')].map((m) => [m.name, m.content]));
}

const alternates = () => [...document.head.querySelectorAll('link[rel="alternate"]')]
  .map((link) => [link.hreflang, link.getAttribute('href')]);

describe('404 page setup', () => {
  afterAll(() => window.history.replaceState({}, '', '/'));

  test('gives English 404s the homepage menus and blue footer', () => {
    expect(render('/bank-accounts.html')).toEqual({
      header: 'no-main-menu',
      'section-nav': '/ca/en/personal/nav',
      'more-nav': '/ca/en/personal/more-services-nav',
      footer: '/ca/en/personal/footer',
      'alternate-us': 'https://www.rbcbank.com/index.html',
    });
    expect(document.querySelector('main .fragment a').getAttribute('href')).toBe('/ca/en/fragments/404');
  });

  test('offers the French homepage in the English 404 language selector', () => {
    render('/bank-accounts.html');
    expect(alternates()).toEqual([['fr-CA', 'https://www.rbcroyalbank.com/ca/fr/personal']]);
  });

  test('offers the English homepage in the French 404 language selector', () => {
    render('/fr/comptes-bancaires.html');
    expect(alternates()).toEqual([['en-CA', 'https://www.rbcroyalbank.com/ca/en/personal']]);
  });

  test('gives French 404s the French menus, footer, language and 404 content', () => {
    expect(render('/fr/comptes-bancaires.html')).toEqual({
      header: 'no-main-menu',
      'section-nav': '/ca/fr/personal/nav',
      'more-nav': '/ca/fr/personal/more-services-nav',
      footer: '/ca/fr/personal/footer',
      'alternate-us': 'https://www.rbcbank.com/index.html',
      lang: 'fr-CA',
    });
    expect(document.title).toBe('RBC Banque Royale - The requested document could not be found on our website');
    expect(document.querySelector('main .fragment a').getAttribute('href')).toBe('/ca/fr/fragments/404');
  });

  test('keeps Chinese and other paths on the English setup', () => {
    expect(render('/sc/missing-page')['more-nav']).toBe('/ca/en/personal/more-services-nav');
  });
});
