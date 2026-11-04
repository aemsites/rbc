import { readFileSync } from 'fs';
import { join } from 'path';

jest.mock('https://da.live/nx/utils/sdk.js', () => ({
  __esModule: true,
  default: Promise.resolve({
    context: { org: 'royal-bank', repo: 'banking', path: '/fr/bank-accounts' },
    actions: { sendHTML: jest.fn(), sendText: jest.fn() },
  }),
}), { virtual: true });

const originalFetch = global.fetch;
const originalResizeObserver = global.ResizeObserver;
const originalBodyClass = document.body.className;
let actions;
const find = (name) => document.querySelector(`.picker-${name}`);
const tick = () => new Promise((resolve) => { setTimeout(resolve, 0); });

function chooseMode(value) {
  const input = document.querySelector(`[name="mode"][value="${value}"]`);
  input.checked = true;
  input.dispatchEvent(new Event('change'));
}

function enterPromotion(name, id) {
  find('promo-name').value = name;
  find('promo-id').value = id;
  find('promo-id').dispatchEvent(new Event('input'));
}

beforeEach(async () => {
  jest.resetModules();
  const html = readFileSync(join(__dirname, '../../../tools/product-picker/product-picker.html'), 'utf8');
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  document.body.className = body.className;
  document.body.innerHTML = body.innerHTML;
  global.ResizeObserver = jest.fn(() => ({ observe: jest.fn() }));
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      data: [{
        path: '/fr/products/advantage-banking',
        name: 'Site-specific account',
        offerName: 'Site-specific offer',
        offerId: 'welcome',
      }],
    }),
  });
  // eslint-disable-next-line import/no-unresolved
  const { default: sdk } = await import('https://da.live/nx/utils/sdk.js');
  ({ actions } = await sdk);
  await import('../../../tools/product-picker/product-picker.js');
  await tick();
});

afterEach(() => {
  global.fetch = originalFetch;
  global.ResizeObserver = originalResizeObserver;
  document.body.className = originalBodyClass;
  document.body.replaceChildren();
  jest.restoreAllMocks();
});

test('connects from another DA site and uses its catalog for product and offer insertion', async () => {
  expect(find('error').hidden).toBe(true);
  expect(find('language').value).toBe('fr');
  expect(global.fetch).toHaveBeenCalledWith(
    'https://main--banking--royal-bank.preview.da.live/products/query-index.json',
    expect.objectContaining({ cache: 'no-store' }),
  );
  document.querySelector('.picker-list button').click();
  expect(find('detail-content').textContent)
    .toContain('https://main--banking--royal-bank.aem.live/fr/products/advantage-banking');
  find('insert').click();
  await tick();
  expect(actions.sendHTML).toHaveBeenCalledWith(
    '<a href="https://main--banking--royal-bank.aem.live/fr/products/advantage-banking">/fr/products/advantage-banking</a>',
  );

  chooseMode('offers');
  document.querySelector('.picker-list button').click();
  find('insert').click();
  await tick();
  expect(actions.sendText).toHaveBeenCalledWith('Site-specific offer:welcome');
});

test('formats a manual promotion as plain text without a product association', async () => {
  expect(document.querySelectorAll('[name="mode"]')).toHaveLength(2);
  expect(find('manual').hidden).toBe(true);
  chooseMode('offers');
  expect(find('manual').hidden).toBe(false);
  expect(find('results').hidden).toBe(false);
  expect(find('filters').hidden).toBe(false);
  expect(find('promo-insert').disabled).toBe(true);
  expect(find('instructions').textContent).toContain('Section Metadata');
  document.querySelector('.picker-list button').click();
  enterPromotion('  Offre spéciale: <img src=x> & bonus  ', '  promo-42  ');
  expect(find('promo-preview').textContent)
    .toBe('Offre spéciale: <img src=x> & bonus:promo-42');
  expect(find('promo-preview').querySelector('img')).toBeNull();
  expect(find('detail-content').querySelector('pre').textContent)
    .toBe('Site-specific offer:welcome');
  expect(find('promo-insert').disabled).toBe(false);
  find('promo-insert').click();
  await tick();
  expect(actions.sendText).toHaveBeenCalledWith('Offre spéciale: <img src=x> & bonus:promo-42');
  expect(actions.sendHTML).not.toHaveBeenCalled();
  find('insert').click();
  await tick();
  expect(actions.sendText).toHaveBeenLastCalledWith('Site-specific offer:welcome');

  chooseMode('products');
  expect(find('manual').hidden).toBe(true);
  expect(find('results').hidden).toBe(false);
  expect(find('promo-insert').disabled).toBe(true);
  chooseMode('offers');
  expect(find('promo-id').value).toBe('  promo-42  ');
  expect(find('promo-insert').disabled).toBe(false);
});

test.each([
  [' ', 'promo', 'required'],
  ['Promotion', '', 'required'],
  ['Promotion', 'bad:id', 'colon'],
])('rejects invalid manual promotion values (%j, %j)', (name, id, message) => {
  chooseMode('offers');
  enterPromotion(name, id);
  expect(find('promo-insert').disabled).toBe(true);
  expect(find('promo-preview').textContent).toContain(message);
  find('promo-insert').click();
  expect(actions.sendText).not.toHaveBeenCalled();
});

test('manual promotion insertion does not wait for the product catalog', async () => {
  let finishLoading;
  global.fetch.mockImplementation(() => new Promise((resolve) => {
    finishLoading = resolve;
  }));
  find('retry').click();
  chooseMode('offers');
  enterPromotion('Standalone offer', 'independent');
  expect(find('promo-insert').disabled).toBe(false);
  find('promo-insert').click();
  await tick();
  expect(actions.sendText).toHaveBeenCalledWith('Standalone offer:independent');
  finishLoading({ ok: true, json: async () => ({ data: [] }) });
  await tick();
  expect(find('promo-id').value).toBe('independent');
  expect(find('promo-insert').disabled).toBe(false);
});

test('manual promotion insertion remains available when the catalog fails to reload', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  global.fetch.mockRejectedValue(new Error('Catalog offline'));
  find('retry').click();
  await tick();
  expect(find('error').textContent).toContain('Catalog offline');
  expect(document.querySelector('[value="offers"]').disabled).toBe(false);
  chooseMode('offers');
  enterPromotion('Standalone offer', 'independent');
  expect(find('promo-insert').disabled).toBe(false);
  find('promo-insert').click();
  await tick();
  expect(actions.sendText).toHaveBeenCalledWith('Standalone offer:independent');
});

test('prevents duplicate insertion and reports an editor failure without losing inputs', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  let rejectInsertion;
  actions.sendText.mockImplementation(() => new Promise((resolve, reject) => {
    rejectInsertion = reject;
  }));
  chooseMode('offers');
  document.querySelector('.picker-list button').click();
  enterPromotion('Standalone offer', 'independent');
  find('promo-insert').click();
  find('promo-insert').click();
  find('insert').click();
  expect(find('promo-name').disabled).toBe(true);
  expect(actions.sendText).toHaveBeenCalledTimes(1);
  rejectInsertion(new Error('Editor unavailable'));
  await tick();
  expect(find('error').textContent).toContain('Editor unavailable');
  expect(find('promo-id').value).toBe('independent');
  expect(find('promo-insert').disabled).toBe(false);
  expect(find('insert').disabled).toBe(false);
});
