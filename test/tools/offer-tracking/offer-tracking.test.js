import { readFileSync } from 'fs';
import { join } from 'path';

jest.mock('https://da.live/nx/utils/sdk.js', () => ({
  __esModule: true,
  default: Promise.resolve({
    context: { org: 'royal-bank', repo: 'banking', path: '/ca/fr/personal/comptes-bancaires' },
    actions: { sendHTML: jest.fn(), sendText: jest.fn() },
  }),
}), { virtual: true });

jest.mock('../../../tools/nx/nx.js', () => ({}));

const originalFetch = global.fetch;
const originalResizeObserver = global.ResizeObserver;
const originalBodyClass = document.body.className;
let actions;
const find = (name) => document.querySelector(`.picker-${name}`);
const tick = () => new Promise((resolve) => { setTimeout(resolve, 0); });

function chooseOfferSource(value) {
  const input = document.querySelector(`[name="offer-source"][value="${value}"]`);
  input.checked = true;
  input.dispatchEvent(new Event('change'));
}

function enterOffer(name, id) {
  find('offer-name').value = name;
  find('offer-id').value = id;
  find('offer-id').dispatchEvent(new Event('input'));
}

async function openPicker(path = '/ca/fr/personal/comptes-bancaires') {
  jest.resetModules();
  const html = readFileSync(join(__dirname, '../../../tools/offer-tracking/offer-tracking.html'), 'utf8');
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  document.body.className = body.className;
  document.body.innerHTML = body.innerHTML;
  global.ResizeObserver = jest.fn(() => ({ observe: jest.fn() }));
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      data: ['/ca/en', '/ca/fr', '/ca/zh-hans', '/ca/zh-hant'].map((prefix) => ({
        path: `${prefix}/products/advantage-banking`,
        name: 'Site-specific account',
        offerName: 'Site-specific offer',
        offerId: 'welcome',
      })),
    }),
  });
  // eslint-disable-next-line import/no-unresolved
  const { default: sdk } = await import('https://da.live/nx/utils/sdk.js');
  const editor = await sdk;
  editor.context.path = path;
  ({ actions } = editor);
  await import('../../../tools/offer-tracking/offer-tracking.js');
  await tick();
}

beforeEach(() => openPicker());

afterEach(() => {
  global.fetch = originalFetch;
  global.ResizeObserver = originalResizeObserver;
  document.body.className = originalBodyClass;
  document.body.replaceChildren();
  jest.restoreAllMocks();
});

test.each([
  ['sc', 'Simplified Chinese'],
  ['tc', 'Traditional Chinese'],
])('uses the %s editor language for product and offer insertion', async (language, label) => {
  const folders = { sc: 'zh-hans', tc: 'zh-hant' };
  await openPicker(`/ca/${folders[language]}/personal/new-to-canada`);
  expect(find('language').value).toBe(language);
  expect(find('language').items.find(({ value }) => value === language).label).toBe(label);
  expect(find('warnings').hidden).toBe(true);
  expect(document.querySelectorAll('.picker-list button')).toHaveLength(1);
  expect(document.querySelector('.picker-list button').textContent)
    .toContain(`/ca/${folders[language]}/products/advantage-banking`);
  find('list').querySelector('button').click();
  find('insert').click();
  await tick();
  expect(actions.sendText).toHaveBeenCalledWith('Site-specific offer:welcome');
  const otherLanguage = language === 'sc' ? 'tc' : 'sc';
  find('language').value = otherLanguage;
  find('language').dispatchEvent(new Event('change'));
  expect(find('insert').disabled).toBe(true);
  expect(document.querySelector('.picker-list button').textContent)
    .toContain(`/ca/${folders[otherLanguage]}/products/advantage-banking`);
});

test('keeps usage instructions visible for both offer sources', () => {
  const help = find('help');
  expect(help.hidden).toBe(false);
  expect(find('instructions').textContent).toContain('analytics tracking');
  chooseOfferSource('manual');
  expect(help.hidden).toBe(false);
});

test('connects from another DA site and uses its catalog for offer insertion', async () => {
  expect(find('error').hidden).toBe(true);
  expect(find('language').value).toBe('fr');
  expect(global.fetch).toHaveBeenCalledWith(
    'https://main--banking--royal-bank.preview.da.live/ca/products/query-index.json',
    expect.objectContaining({ cache: 'no-store' }),
  );
  document.querySelector('.picker-list button').click();
  find('insert').click();
  await tick();
  expect(actions.sendText).toHaveBeenCalledWith('Site-specific offer:welcome');
});

test('uses one analytics insertion button for mutually exclusive offer sources', async () => {
  expect(find('manual').hidden).toBe(true);
  expect(find('offer-settings').hidden).toBe(false);
  expect(find('offer-settings').textContent).toContain('analytics tracking only');
  expect(document.body.textContent).not.toMatch(/promo(?:tion)?/i);
  expect(document.body.textContent).not.toMatch(/Insert Product/);
  expect(find('insert').textContent).toBe('Insert Offer ID');
  expect([...document.querySelectorAll('button')].filter((button) => button.textContent.startsWith('Insert')))
    .toHaveLength(1);
  expect(find('manual').hidden).toBe(true);
  expect(find('results').hidden).toBe(false);
  expect(find('filters').hidden).toBe(false);
  expect(find('insert').disabled).toBe(true);
  expect(find('instructions').textContent).toContain('Section Metadata');
  document.querySelector('.picker-list button').click();
  expect(find('detail-content').querySelector('pre').textContent)
    .toBe('Site-specific offer:welcome');
  chooseOfferSource('manual');
  expect(find('manual').hidden).toBe(false);
  expect(find('results').hidden).toBe(true);
  expect(find('filters').hidden).toBe(true);
  expect(find('search-label').hidden).toBe(true);
  expect(find('insert').disabled).toBe(true);
  enterOffer('  Offre spéciale: <img src=x> & bonus  ', '  offer-42  ');
  expect(find('detail-content').querySelector('pre').textContent)
    .toBe('Offre spéciale: <img src=x> & bonus:offer-42');
  expect(find('detail-content').querySelector('img')).toBeNull();
  expect(find('insert').disabled).toBe(false);
  find('insert').click();
  await tick();
  expect(actions.sendText).toHaveBeenCalledWith('Offre spéciale: <img src=x> & bonus:offer-42');
  expect(actions.sendHTML).not.toHaveBeenCalled();
  chooseOfferSource('catalog');
  expect(find('manual').hidden).toBe(true);
  expect(find('results').hidden).toBe(false);
  expect(find('filters').hidden).toBe(false);
  expect(find('detail-content').querySelector('pre').textContent)
    .toBe('Site-specific offer:welcome');
  find('insert').click();
  await tick();
  expect(actions.sendText).toHaveBeenLastCalledWith('Site-specific offer:welcome');

  chooseOfferSource('manual');
  expect(find('offer-id').value).toBe('  offer-42  ');
  expect(find('insert').disabled).toBe(false);
});

test.each([
  [' ', 'offer', 'required'],
  ['Offer', '', 'required'],
  ['Offer', 'bad:id', 'colon'],
])('rejects invalid manual offer values (%j, %j)', (name, id, message) => {
  chooseOfferSource('manual');
  enterOffer(name, id);
  expect(find('insert').disabled).toBe(true);
  expect(find('selection').textContent).toContain(message);
  find('insert').click();
  expect(actions.sendText).not.toHaveBeenCalled();
});

test('an incomplete catalog offer does not block a valid manual offer', async () => {
  global.fetch.mockResolvedValue({
    ok: true,
    json: async () => ({
      data: [{ path: '/ca/fr/products/advantage-banking', offerName: 'Missing ID' }],
    }),
  });
  find('retry').click();
  await tick();
  document.querySelector('.picker-list button').click();
  expect(find('insert').disabled).toBe(true);
  expect(find('selection').textContent).toContain('required');
  chooseOfferSource('manual');
  enterOffer('Complete offer', 'manual-id');
  expect(find('insert').disabled).toBe(false);
  expect(find('selection').textContent).not.toContain('required');
  find('insert').click();
  await tick();
  expect(actions.sendText).toHaveBeenCalledWith('Complete offer:manual-id');
  chooseOfferSource('catalog');
  expect(find('insert').disabled).toBe(true);
});

test('manual offer insertion does not wait for the product catalog', async () => {
  let finishLoading;
  global.fetch.mockImplementation(() => new Promise((resolve) => {
    finishLoading = resolve;
  }));
  find('retry').click();
  chooseOfferSource('manual');
  enterOffer('Standalone offer', 'independent');
  expect(find('insert').disabled).toBe(false);
  find('insert').click();
  await tick();
  expect(actions.sendText).toHaveBeenCalledWith('Standalone offer:independent');
  finishLoading({ ok: true, json: async () => ({ data: [] }) });
  await tick();
  expect(find('offer-id').value).toBe('independent');
  expect(find('insert').disabled).toBe(false);
});

test('manual offer insertion remains available when the catalog fails to reload', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  global.fetch.mockRejectedValue(new Error('Catalog offline'));
  find('retry').click();
  await tick();
  expect(find('error').textContent).toContain('Catalog offline');
  chooseOfferSource('manual');
  enterOffer('Standalone offer', 'independent');
  expect(find('insert').disabled).toBe(false);
  find('insert').click();
  await tick();
  expect(actions.sendText).toHaveBeenCalledWith('Standalone offer:independent');
});

test('prevents duplicate insertion and reports an editor failure without losing inputs', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  let rejectInsertion;
  actions.sendText.mockImplementation(() => new Promise((resolve, reject) => {
    rejectInsertion = reject;
  }));
  chooseOfferSource('manual');
  enterOffer('Standalone offer', 'independent');
  find('insert').click();
  find('insert').click();
  expect(find('offer-name').disabled).toBe(true);
  expect(document.querySelector('[name="offer-source"][value="catalog"]').disabled).toBe(true);
  expect(actions.sendText).toHaveBeenCalledTimes(1);
  rejectInsertion(new Error('Editor unavailable'));
  await tick();
  expect(find('error').textContent).toContain('Editor unavailable');
  expect(find('offer-id').value).toBe('independent');
  expect(find('insert').disabled).toBe(false);
});
