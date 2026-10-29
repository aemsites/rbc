import { readFileSync } from 'fs';
import { join } from 'path';
// eslint-disable-next-line import/no-unresolved
import sdk from 'https://da.live/nx/utils/sdk.js';

jest.mock('https://da.live/nx/utils/sdk.js', () => ({
  __esModule: true,
  default: Promise.resolve({
    context: { org: 'royal-bank', repo: 'banking', path: '/fr/bank-accounts' },
    actions: { sendHTML: jest.fn(), sendText: jest.fn() },
  }),
}), { virtual: true });

test('connects from another DA site and uses its catalog for product and offer insertion', async () => {
  const originalFetch = global.fetch;
  const originalResizeObserver = global.ResizeObserver;
  const originalBodyClass = document.body.className;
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
  try {
    await import('../../../tools/product-picker/product-picker.js');
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    const { actions } = await sdk;
    expect(document.querySelector('.picker-error').hidden).toBe(true);
    expect(document.querySelector('.picker-language').value).toBe('fr');
    expect(global.fetch).toHaveBeenCalledWith(
      'https://main--banking--royal-bank.preview.da.live/products/query-index.json',
      expect.objectContaining({ cache: 'no-store' }),
    );
    document.querySelector('.picker-list button').click();
    expect(document.querySelector('.picker-detail-content').textContent)
      .toContain('https://main--banking--royal-bank.aem.live/fr/products/advantage-banking');
    document.querySelector('.picker-insert').click();
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(actions.sendHTML).toHaveBeenCalledWith(
      '<a href="https://main--banking--royal-bank.aem.live/fr/products/advantage-banking">/fr/products/advantage-banking</a>',
    );

    const offers = document.querySelector('[name="mode"][value="offers"]');
    offers.checked = true;
    offers.dispatchEvent(new Event('change'));
    document.querySelector('.picker-list button').click();
    document.querySelector('.picker-insert').click();
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(actions.sendText).toHaveBeenCalledWith('Site-specific offer:welcome');
  } finally {
    global.fetch = originalFetch;
    global.ResizeObserver = originalResizeObserver;
    document.body.className = originalBodyClass;
    document.body.replaceChildren();
  }
});
