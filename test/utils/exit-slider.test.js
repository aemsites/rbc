import { loadFragment } from '../../blocks/fragment/fragment.js';
import { getMetadata } from '../../scripts/aem.js';
import { sectionPromotion, trackProduct, trackPromotion } from '../../scripts/ecommerce-analytics.js';
import showExitSlider, { sliderPath } from '../../utils/exit-slider.js';

jest.mock('../../blocks/fragment/fragment.js', () => ({ loadFragment: jest.fn() }));
jest.mock('../../utils/products.js', () => ({
  ROOTS: { 'fr-CA': '/fr/' },
  getProduct: jest.fn(async (ref) => (ref === '/products/signature-no-limit'
    ? { productCode: 'SNL', name: 'Signature No Limit', category: 'chequing' } : undefined)),
}));

function variant({ promo = '', product = '', paragraphs = '<p>No monthly fees<sup>2</sup>.</p>' } = {}) {
  const main = document.createElement('main');
  main.innerHTML = `<div class="section"${promo ? ` data-promo="${promo}"` : ''}${product ? ` data-product="${product}"` : ''}><div class="default-content-wrapper">
    <p><picture><img src="/media.svg" alt=""></picture></p>
    <h3>Get $150 when you open an account</h3>${paragraphs}
    <p><a href="/offers">View Offer Details</a></p></div></div>`;
  return main;
}

const tray = () => document.querySelector('.exit-slider');

beforeEach(() => {
  document.body.innerHTML = '';
  window.hlx = { codeBasePath: '' };
  window.placeholders = { data: { close: 'Fermer' } };
  window.matchMedia = jest.fn(() => ({ matches: false }));
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((fn) => fn());
  loadFragment.mockReset();
  sectionPromotion.mockReset().mockReturnValue(null);
  trackPromotion.mockReset();
  trackProduct.mockReset();
  window.dataLayer = [];
});

test('the variant\'s fragment is in the page\'s language', () => {
  expect(sliderPath('student')).toBe('/fragments/pzn/exit-slider/student');
  getMetadata.mockImplementationOnce((key) => (key === 'lang' ? 'fr-CA' : null));
  expect(sliderPath('student')).toBe('/fr/fragments/pzn/exit-slider/student');
});

test('shows the fragment as an open tray: image, copy, link and close', async () => {
  loadFragment.mockResolvedValue(variant());
  await showExitSlider('student');
  expect(loadFragment).toHaveBeenCalledWith('/fragments/pzn/exit-slider/student');
  expect([...tray().querySelector('.exit-slider-inner').children].map((e) => e.className)).toEqual([
    'exit-slider-media', 'exit-slider-content', 'exit-slider-cta', 'exit-slider-close',
  ]);
  expect(tray().querySelector('.exit-slider-content').textContent).toContain('No monthly fees');
  expect(tray().querySelector('.exit-slider-cta a').getAttribute('href')).toBe('/offers');
  expect(tray().getAttribute('aria-labelledby')).toBe(tray().querySelector('h3').id);
  expect(tray().querySelector('.exit-slider-close').getAttribute('aria-label')).toBe('Fermer');
  expect(tray().classList.contains('exit-slider-open')).toBe(true);
  expect(trackPromotion).not.toHaveBeenCalled();
});

test('the fragment\'s promo metadata tracks the tray as a promotion selected by its link', async () => {
  const offer = { name: 'FY27 Q1 Campaign', id: 'accounts_slider_1' };
  sectionPromotion.mockReturnValue(offer);
  loadFragment.mockResolvedValue(variant({ promo: 'FY27 Q1 Campaign:accounts_slider_1' }));
  await showExitSlider('mass');
  const [element, identity, link, content, image] = trackPromotion.mock.calls[0];
  expect(element).toBe(tray());
  expect(identity).toBe(offer);
  expect(link).toBe(tray().querySelector('.exit-slider-cta a'));
  expect(content.className).toBe('exit-slider-content');
  expect(image.getAttribute('src')).toBe('/media.svg');
});

test('a product reference tracks the tray as that product, for item events', async () => {
  loadFragment.mockResolvedValue(variant({ product: '/products/signature-no-limit' }));
  await showExitSlider('abandoned-snl');
  expect(trackProduct).toHaveBeenCalledWith(
    tray(),
    { productCode: 'SNL', name: 'Signature No Limit', category: 'chequing' },
    { list: tray(), listTitle: 'exit-slider' },
  );
  expect(trackPromotion).not.toHaveBeenCalled();
});

test('one tray at a time; bad names and missing fragments show nothing', async () => {
  loadFragment.mockResolvedValue(variant());
  await showExitSlider('student');
  await showExitSlider('mass');
  await showExitSlider('../secret');
  expect(loadFragment).toHaveBeenCalledTimes(1);
  expect(document.querySelectorAll('.exit-slider')).toHaveLength(1);

  document.body.innerHTML = '';
  loadFragment.mockResolvedValue(null);
  await showExitSlider('missing');
  expect(tray()).toBeNull();
});

test('close slides the tray away and removes it', async () => {
  loadFragment.mockResolvedValue(variant());
  await showExitSlider('student');
  tray().querySelector('.exit-slider-close').click();
  expect(window.dataLayer).toEqual([{ event: 'exit_slider_dismiss', exit_slider: 'student' }]);
  expect(tray().classList.contains('exit-slider-open')).toBe(false);
  tray().dispatchEvent(new Event('transitionend'));
  expect(tray()).toBeNull();
});
