import { loadFragment } from '../../blocks/fragment/fragment.js';
import { getMetadata } from '../../scripts/aem.js';
import { sectionPromotion, trackProduct, trackPromotion } from '../../scripts/ecommerce-analytics.js';
import showExitSlider, { overlayPath } from '../../utils/exit-slider.js';

jest.mock('../../blocks/fragment/fragment.js', () => ({ loadFragment: jest.fn() }));
jest.mock('../../utils/products.js', () => ({
  getProduct: jest.fn(async (ref) => (ref === '/products/signature-no-limit'
    ? {
      productCode: 'SNL', name: 'Signature No Limit', category: 'chequing', offerEndDate: '2027-03-01',
    } : undefined)),
}));

function variant({
  promo = '', product = '', meta = '', paragraphs = '<p>No monthly fees<sup>2</sup>.</p>',
} = {}) {
  const main = document.createElement('main');
  main.innerHTML = `<div class="section"${promo ? ` data-promo="${promo}"` : ''}${product ? ` data-product="${product}"` : ''} ${meta}><div class="default-content-wrapper">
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
  expect(overlayPath('student')).toBe('/ca/en/fragments/pzn/exit-intent/student');
  getMetadata.mockImplementationOnce((key) => (key === 'lang' ? 'fr-CA' : null));
  expect(overlayPath('student')).toBe('/ca/fr/fragments/pzn/exit-intent/student');
});

test('shows the fragment as an open tray: image, copy, link and close', async () => {
  loadFragment.mockResolvedValue(variant());
  await showExitSlider('student');
  expect(loadFragment).toHaveBeenCalledWith('/ca/en/fragments/pzn/exit-intent/student');
  expect([...tray().querySelector('.exit-slider-inner').children].map((e) => e.className)).toEqual([
    'exit-slider-media', 'exit-slider-heading', 'exit-slider-content', 'exit-slider-cta', 'exit-slider-close',
  ]);
  expect(tray().querySelector('.exit-slider-heading').tagName).toBe('H3');
  expect(tray().querySelector('.exit-slider-content').textContent).toContain('No monthly fees');
  expect(tray().querySelector('.exit-slider-content h3')).toBeNull();
  expect(tray().querySelector('.exit-slider-cta a').getAttribute('href')).toBe('/offers');
  expect(tray().getAttribute('aria-labelledby')).toBe(tray().querySelector('h3').id);
  expect(tray().querySelector('.exit-slider-close').getAttribute('aria-label')).toBe('Fermer');
  expect(tray().classList.contains('exit-slider-open')).toBe(true);
  expect(trackPromotion).not.toHaveBeenCalled();
  expect(tray().dataset.blockName).toBe('exit-intent');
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
    expect.objectContaining({ productCode: 'SNL' }),
    { list: tray(), listTitle: 'exit-intent' },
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
  expect(window.dataLayer).toEqual([{ event: 'overlay_dismiss', overlay_dismiss: { type: 'slider', tactic: 'exit-intent', variant: 'student' } }]);
  expect(tray().classList.contains('exit-slider-open')).toBe(false);
  tray().dispatchEvent(new Event('transitionend'));
  expect(tray()).toBeNull();
});

test('another tactic\'s slider loads from its own folder and names its events after it', async () => {
  expect(overlayPath('mass', 'abandoned-application')).toBe('/ca/en/fragments/pzn/abandoned-application/mass');
  loadFragment.mockResolvedValue(variant({ product: '/products/signature-no-limit' }));
  await showExitSlider('mass', 'abandoned-application');
  expect(loadFragment).toHaveBeenCalledWith('/ca/en/fragments/pzn/abandoned-application/mass');
  expect(trackProduct).toHaveBeenCalledWith(tray(), expect.anything(), { list: tray(), listTitle: 'abandoned-application' });
  expect(tray().dataset.blockName).toBe('abandoned-application');
  tray().querySelector('.exit-slider-close').click();
  expect(window.dataLayer).toEqual([{ event: 'overlay_dismiss', overlay_dismiss: { type: 'slider', tactic: 'abandoned-application', variant: 'mass' } }]);
});

test('a bad folder name shows nothing', async () => {
  loadFragment.mockResolvedValue(variant());
  await showExitSlider('mass', '../modals');
  expect(loadFragment).not.toHaveBeenCalled();
  expect(tray()).toBeNull();
});

describe('countdown', () => {
  const COUNTDOWN = 'data-countdown="Offer ends {date}" data-offer-ends="2027-03-01"';
  // Toronto is UTC-5 until March 14, 2027
  const at = (toronto) => jest.setSystemTime(new Date(`${toronto}-05:00`));
  const digits = () => [...tray().querySelectorAll('.exit-slider-countdown-value')].map((e) => e.textContent);

  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  test('in the offer\'s last week it ticks between the copy and the link, under its label', async () => {
    at('2027-02-27T12:00:00');
    window.placeholders = { data: { close: 'Close', countdownDays: 'Jours' } };
    loadFragment.mockResolvedValue(variant({ meta: COUNTDOWN }));
    await showExitSlider('mass');
    expect([...tray().querySelector('.exit-slider-inner').children].map((e) => e.className)).toEqual([
      'exit-slider-media', 'exit-slider-heading', 'exit-slider-content', 'exit-slider-countdown', 'exit-slider-cta', 'exit-slider-close',
    ]);
    expect(tray().querySelector('.exit-slider-countdown-label').textContent).toBe('Offer ends March 1, 2027');
    expect(digits()).toEqual(['02', '12', '00', '00']);
    expect(tray().querySelector('.exit-slider-countdown-name').textContent).toBe('Jours');
    expect(tray().querySelector('[role=timer]').getAttribute('aria-label')).toBe('2 Jours 12 Hours 0 Mins');
    jest.advanceTimersByTime(1000);
    expect(digits()).toEqual(['02', '11', '59', '59']);
  });

  test('before the last week the slider shows without it', async () => {
    at('2027-02-17T12:00:00');
    loadFragment.mockResolvedValue(variant({ meta: COUNTDOWN }));
    await showExitSlider('mass');
    expect(tray()).not.toBeNull();
    expect(tray().querySelector('.exit-slider-countdown')).toBeNull();
  });

  test('half an hour before the end the slider no longer shows, and an open one goes', async () => {
    at('2027-03-01T23:30:00');
    loadFragment.mockResolvedValue(variant({ meta: COUNTDOWN }));
    await showExitSlider('mass');
    expect(tray()).toBeNull();

    at('2027-03-01T23:29:58');
    loadFragment.mockResolvedValue(variant({ meta: COUNTDOWN }));
    await showExitSlider('mass');
    expect(tray()).not.toBeNull();
    jest.advanceTimersByTime(3000);
    expect(tray()).toBeNull();
  });

  test('the end date can come from the product record', async () => {
    at('2027-02-28T12:00:00');
    loadFragment.mockResolvedValue(variant({ product: '/products/signature-no-limit', meta: 'data-countdown="Only {days} left"' }));
    await showExitSlider('abandoned-snl');
    expect(tray().querySelector('.exit-slider-countdown-label').textContent).toBe('Only 2 days left');
  });
});
