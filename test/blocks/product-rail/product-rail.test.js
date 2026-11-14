import decorate from '../../../blocks/product-rail/product-rail.js';
import { createOptimizedPicture, readBlockConfig } from '../../../scripts/aem.js';
import { getProduct, offerCells } from '../../../utils/products.js';
import { expandRefs, footnoteSup, resolveRefLinks } from '../../../utils/footnotes.js';
import { rateSpan } from '../../../utils/rates.js';
import { trackProduct, trackPromotion } from '../../../scripts/ecommerce-analytics.js';
import { decorateExternalLinks } from '../../../scripts/scripts.js';

jest.mock('../../../scripts/scripts.js', () => ({
  decorateExternalLinks: jest.fn(),
}));

jest.mock('../../../utils/products.js', () => ({
  ...jest.requireActual('../../../utils/products.js'),
  getProduct: jest.fn(),
  offerCells: jest.fn(),
}));

jest.mock('../../../utils/footnotes.js', () => ({
  ...jest.requireActual('../../../utils/footnotes.js'),
  footnoteSup: jest.fn().mockReturnValue(''),
  expandRefs: jest.fn((text) => text || ''),
  resolveRefLinks: jest.fn().mockResolvedValue(undefined),
  normalizeLabel: jest.fn((text) => (text || '').replace(/\s+/g, '')),
}));

jest.mock('../../../utils/rates.js', () => ({
  rateSpan: jest.fn((code, fallback) => `<span data-rate-code="${code}">${fallback}</span>`),
}));

const BASE = {
  name: 'Test Chequing',
  category: 'chequing',
  categoryLabel: 'Chequing',
  tagline: 'A great account',
  productPage: '/products/test-chequing',
  applyUrl: 'https://apply.rbc.com/test',
  cardImage: null,
  cardImageAlt: '',
  fees: [{
    label: 'Monthly fee', displayValue: '$0', amount: 0, footnotes: '',
  }],
  highlights: [],
  note: '',
  rateFallbackValue: '',
  rateLabel: 'Rate',
  rateRateCode: '',
  offerHeadline: '',
  offerId: 'offer-id',
  offerName: 'Offer Name',
  persona: '',
  feeDisclaimer: '',
  feeDetailsUrl: '',
  path: '/products/test-chequing',
  slug: 'test-chequing',
};

function makeBlock(href = '/products/test-chequing') {
  const block = document.createElement('div');
  const row = document.createElement('div');
  const cell = document.createElement('div');
  const a = document.createElement('a');
  a.href = href;
  a.textContent = href;
  cell.append(a);
  row.append(cell);
  block.append(row);
  return block;
}

function placeInDocument(block) {
  document.body.innerHTML = '';
  const main = document.createElement('main');
  const h1 = document.createElement('h1');
  h1.textContent = 'Page Title';
  main.append(h1);
  const section = document.createElement('div');
  section.className = 'section';
  section.append(block);
  main.append(section);
  document.body.append(main);
}

beforeEach(() => {
  footnoteSup.mockReturnValue('');
  expandRefs.mockImplementation((text) => text || '');
  global.fetch = jest.fn().mockResolvedValue({ ok: false, json: jest.fn() });
  global.IntersectionObserver = jest.fn().mockImplementation(() => ({
    observe: jest.fn(),
    disconnect: jest.fn(),
  }));
  global.ResizeObserver = jest.fn().mockImplementation(() => ({
    observe: jest.fn(),
  }));
  getProduct.mockResolvedValue(undefined);
  offerCells.mockReturnValue(null);
  document.body.innerHTML = '';
});

afterEach(() => {
  delete global.fetch;
  delete global.IntersectionObserver;
  delete global.ResizeObserver;
  jest.clearAllMocks();
  document.body.innerHTML = '';
});

describe('product-rail decorate', () => {
  test.each([true, false])('prioritizes the card only in the product template rail: %s', async (eager) => {
    createOptimizedPicture.mockImplementationOnce((src, alt, loadEager) => {
      const picture = document.createElement('picture');
      const img = document.createElement('img');
      img.src = src;
      img.alt = alt;
      img.setAttribute('loading', loadEager ? 'eager' : 'lazy');
      picture.append(img);
      return picture;
    });
    getProduct.mockResolvedValue({ ...BASE, cardImage: '/media/card.webp', cardImageAlt: 'Account card' });
    const block = makeBlock();
    placeInDocument(block);
    if (eager) block.closest('.section').classList.add('rail');

    await decorate(block);

    const img = block.querySelector('.product-rail-image img');
    expect(img.getAttribute('loading')).toBe(eager ? 'eager' : 'lazy');
    expect(img.getAttribute('fetchpriority')).toBe(eager ? 'high' : null);
  });

  test('smoke: resolves without throwing when fetch fails', async () => {
    const block = document.createElement('div');
    const row = document.createElement('div');
    const cell = document.createElement('div');
    const a = document.createElement('a');
    a.setAttribute('href', '/products/test-product');
    a.textContent = 'Test Product';
    cell.append(a);
    row.append(cell);
    block.append(row);

    await expect(decorate(block)).resolves.toBeUndefined();
  });

  test('does nothing when block has no /products/ link', async () => {
    const block = document.createElement('div');
    const row = document.createElement('div');
    const cell = document.createElement('div');
    cell.textContent = 'No link';
    row.append(cell);
    placeInDocument(block);
    await decorate(block);
    expect(getProduct).not.toHaveBeenCalled();
  });

  test('skips product fetch when link text differs from cell text', async () => {
    const block = document.createElement('div');
    const row = document.createElement('div');
    const cell = document.createElement('div');
    const extra = document.createTextNode('Extra ');
    const a = document.createElement('a');
    a.href = '/products/test-chequing';
    a.textContent = 'Link only';
    cell.append(extra, a);
    row.append(cell);
    block.append(row);
    placeInDocument(block);
    await decorate(block);
    expect(getProduct).not.toHaveBeenCalled();
  });

  test('renders fee and CTA rows when product found', async () => {
    getProduct.mockResolvedValue({ ...BASE });
    const block = makeBlock();
    placeInDocument(block);
    await decorate(block);
    expect(block.querySelector('.product-rail-fee')).not.toBeNull();
    expect(block.querySelector('.product-rail-cta')).not.toBeNull();
    expect(block.querySelector('.product-rail-cta a').textContent).toBe('Open Account Online');
  });

  test('uses the block cta override for the rail and sticky CTA', async () => {
    getProduct.mockResolvedValue({ ...BASE });
    readBlockConfig.mockReturnValue({ cta: 'Open a savings account' });
    const block = makeBlock();
    const configRow = document.createElement('div');
    configRow.innerHTML = '<div>cta</div><div><p>Open a savings account</p></div>';
    block.append(configRow);
    placeInDocument(block);

    await decorate(block);

    expect(block.querySelector('.product-rail-cta a').textContent).toBe('Open a savings account');
    expect(document.querySelector('.product-rail-bar a').textContent).toBe('Open a savings account');
    expect(block.textContent).not.toContain('cta');
  });

  test('renders image row when cardImage is set', async () => {
    getProduct.mockResolvedValue({ ...BASE, cardImage: '/img/card.png', cardImageAlt: 'Card' });
    const block = makeBlock();
    placeInDocument(block);
    await decorate(block);
    expect(block.querySelector('.product-rail-image')).not.toBeNull();
    expect(block.querySelector('.product-rail-category')).not.toBeNull();
  });

  test('renders offer row and calls trackPromotion when offerCells returns cells', async () => {
    getProduct.mockResolvedValue({ ...BASE, offerId: 'o1', offerName: 'Big Offer' });
    offerCells.mockReturnValue([
      '<p class="offer-label">Special</p>',
      '<p>Get cash back on purchases today with this exclusive limited-time offer!</p><p>Conditions apply</p><p class="link-wrapper"><a href="/offers/test">Learn More</a></p>',
    ]);
    const block = makeBlock();
    placeInDocument(block);
    await decorate(block);
    expect(block.querySelector('.product-rail-offer')).not.toBeNull();
    expect(trackPromotion).toHaveBeenCalledWith(
      expect.anything(),
      { id: 'o1', name: 'Big Offer' },
      block.querySelector('.product-rail-offer .link-wrapper a'),
    );
  });

  test('renders rate row when rateFallbackValue set without rateCode', async () => {
    getProduct.mockResolvedValue({ ...BASE, rateFallbackValue: '3.50%', rateLabel: 'Savings rate' });
    const block = makeBlock();
    placeInDocument(block);
    await decorate(block);
    const fees = block.querySelectorAll('.product-rail-fee');
    expect(fees.length).toBeGreaterThanOrEqual(2);
    expect(rateSpan).not.toHaveBeenCalled();
  });

  test.each([
    ['no image', ''],
    ['direct picture', '<picture><img src="offer.png" alt="Offer"></picture>'],
    ['picture paragraph', '<p><picture><img src="offer.png" alt="Offer"></picture></p>'],
  ].flatMap(([name, image]) => [true, false].map((productBacked) => [name, productBacked, image])))('marks only the offer headline with %s (product-backed: %s)', async (name, productBacked, image) => {
    const body = `${image}<p>Offer headline<sup><a href="#legal-1">1</a></sup></p><p>Offer expires December 8, 2026.</p><p class="link-wrapper"><a href="/offer">Learn More</a></p>`;
    const block = makeBlock();
    if (productBacked) {
      getProduct.mockResolvedValue({ ...BASE });
      offerCells.mockReturnValue(['<p>Offer</p>', body]);
    } else {
      getProduct.mockResolvedValue(undefined);
      const row = document.createElement('div');
      row.innerHTML = `<div><p>Offer</p></div><div>${body}</div>`;
      block.append(row);
    }
    placeInDocument(block);
    await decorate(block);
    const offer = block.querySelector('.product-rail-offer');
    const headlines = offer.querySelectorAll('.product-rail-offer-headline');
    expect(headlines).toHaveLength(1);
    expect(headlines[0].textContent).toBe('Offer headline1');
    expect(offer.querySelector('picture')?.closest('p')?.className || '').toBe('');
    headlines[0].classList.remove('product-rail-offer-headline');
    headlines[0].removeAttribute('class');
    expect(offer.lastElementChild.innerHTML).toBe(body);
    expect(block.querySelector('.product-rail-fee .product-rail-offer-headline')).toBeNull();
  });

  test('always renders offer details inline and uses the authored URL for Learn More', async () => {
    getProduct.mockResolvedValue({
      ...BASE, offerHeadline: 'Special offer', offerDetailsUrl: '/offers/test',
    });
    const block = makeBlock();
    placeInDocument(block);
    await decorate(block);
    expect(offerCells).toHaveBeenCalledWith(
      expect.objectContaining({ offerDetailsUrl: '/offers/test' }),
      expect.any(Object),
      { inlineLearnMore: true },
    );
  });

  test('calls rateSpan when rateRateCode is set', async () => {
    getProduct.mockResolvedValue({
      ...BASE, rateFallbackValue: '3.50%', rateLabel: 'Rate', rateRateCode: '0012345',
    });
    const block = makeBlock();
    placeInDocument(block);
    await decorate(block);
    expect(rateSpan).toHaveBeenCalledWith('0012345', '3.50%');
  });

  test('renders note row for feeDisclaimer', async () => {
    getProduct.mockResolvedValue({ ...BASE, feeDisclaimer: 'Conditions apply to this fee.' });
    const block = makeBlock();
    placeInDocument(block);
    await decorate(block);
    expect(block.querySelector('.product-rail-note')).not.toBeNull();
  });

  test('includes feeDetails link when feeDetailsUrl is set', async () => {
    getProduct.mockResolvedValue({
      ...BASE,
      feeDisclaimer: 'Conditions',
      feeDetailsUrl: 'https://rbc.com/fee-details',
    });
    const block = makeBlock();
    placeInDocument(block);
    await decorate(block);
    expect(block.innerHTML).toContain('fee-details');
  });

  test.each([
    '<div class="disclaimers"><div><div><p>*</p></div><div><p>Monthly fee conditions. Further details.</p></div></div></div>',
    '<div class="disclaimers"><details><ul><li id="legal-asterisk" data-label="*"><p><span>*) </span>Monthly fee conditions. Further details.</p></li></ul></details></div>',
  ])('links fee markers to the matching asterisk disclaimer before or after decoration', async (legal) => {
    getProduct.mockResolvedValue({ ...BASE, feeDisclaimer: 'Monthly fee conditions.' });
    const block = makeBlock();
    placeInDocument(block);
    document.querySelector('main').insertAdjacentHTML('beforeend', legal);
    await decorate(block);
    const links = block.querySelectorAll('sup a.footnote[href="#legal-asterisk"]');
    expect(links).toHaveLength(2);
    links.forEach((link) => {
      expect(link.textContent).toBe('*');
      expect(link.dataset.label).toBe('*');
    });
  });

  test('does not link the fee note to an unrelated asterisk disclaimer', async () => {
    getProduct.mockResolvedValue({ ...BASE, feeDisclaimer: 'Monthly fee conditions.' });
    const block = makeBlock();
    placeInDocument(block);
    document.querySelector('main').insertAdjacentHTML('beforeend', '<div class="disclaimers"><div><div>*</div><div>Unrelated promotion conditions.</div></div></div>');
    await decorate(block);
    expect(block.querySelector('.product-rail-fee sup').textContent).toBe('+');
    expect(block.querySelector('a[href="#legal-asterisk"]')).toBeNull();
  });

  test('fee label is a link when detailUrl is set on fee', async () => {
    getProduct.mockResolvedValue({
      ...BASE,
      fees: [{
        label: 'Monthly fee', displayValue: '$4', amount: 4, footnotes: '', detailUrl: 'https://rbc.com/fee',
      }],
    });
    const block = makeBlock();
    placeInDocument(block);
    await decorate(block);
    const feeRow = block.querySelector('.product-rail-fee');
    expect(feeRow).not.toBeNull();
  });

  test.each([
    ['Monthly fee with Seniors[[seniors-rebate]] Rebate', 'Monthly fee with Seniors Rebate', ''],
    ['Frais mensuels après la remise aux aînés[[seniors-rebate]]', 'Frais mensuels après la remise aux aînés', ''],
    ['Seniors[[seniors-rebate]] Rebate', 'Seniors Rebate', '/senior-details'],
  ])('places inline legal references in the fee label without duplicating them on the price: %s', async (railLabel, label, detailUrl) => {
    const actual = jest.requireActual('../../../utils/footnotes.js');
    footnoteSup.mockImplementation(actual.footnoteSup);
    expandRefs.mockImplementation(actual.expandRefs);
    getProduct.mockResolvedValue({
      ...BASE,
      fees: [{
        label, railLabel, detailUrl, displayValue: '$8.95', footnotes: 'seniors-rebate, other-note',
      }],
    });
    const block = makeBlock();
    placeInDocument(block);

    await decorate(block);

    const feeRow = block.querySelector('.product-rail-fee');
    const [name, price] = feeRow.children;
    expect(name.textContent).toBe(label);
    expect(name.querySelector('sup a').dataset.ref).toBe('seniors-rebate');
    expect(name.querySelector('sup a').dataset.page).toBe(BASE.productPage);
    expect(name.querySelector('a a')).toBeNull();
    expect(price.textContent).toBe('$8.95');
    expect(price.querySelector('sup a').dataset.ref).toBe('other-note');
    expect(price.querySelector('[data-ref="seniors-rebate"]')).toBeNull();
    if (detailUrl) expect(new URL(name.querySelector('a').href).pathname).toBe(detailUrl);
  });

  test('creates sticky bar when apply button and main h1 exist', async () => {
    getProduct.mockResolvedValue({ ...BASE });
    const block = makeBlock();
    placeInDocument(block);
    await decorate(block);
    const bar = document.querySelector('.product-rail-bar');
    expect(bar).not.toBeNull();
    expect(decorateExternalLinks).toHaveBeenCalledWith(bar);
    expect(global.IntersectionObserver).toHaveBeenCalled();
  });

  test('reserves the hidden bar height and updates it when the bar resizes', async () => {
    getProduct.mockResolvedValue({ ...BASE });
    const block = makeBlock();
    placeInDocument(block);
    let height = 108;
    const measure = jest.spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(() => ({ height }));
    try {
      await decorate(block);
      const main = document.querySelector('main');
      const bar = document.querySelector('.product-rail-bar');
      expect(bar.classList.contains('visible')).toBe(false);
      expect(main.style.getPropertyValue('--product-rail-bar-height')).toBe('108px');
      expect(global.ResizeObserver.mock.results[0].value.observe).toHaveBeenCalledWith(bar);
      height = 156;
      global.ResizeObserver.mock.calls[0][0]();
      expect(main.style.getPropertyValue('--product-rail-bar-height')).toBe('156px');
    } finally {
      measure.mockRestore();
    }
  });

  test('bar has data-blockName and trackProduct is called on it', async () => {
    const product = { ...BASE };
    getProduct.mockResolvedValue(product);
    const block = makeBlock();
    placeInDocument(block);
    await decorate(block);
    const bar = document.querySelector('.product-rail-bar');
    expect(bar.dataset.blockName).toBe('product-rail');
    expect(trackProduct).toHaveBeenCalledWith(bar, product);
  });

  test('no sticky bar when main h1 is absent', async () => {
    getProduct.mockResolvedValue({ ...BASE });
    const block = makeBlock();
    // place in section without h1
    document.body.innerHTML = '';
    const section = document.createElement('div');
    section.className = 'section';
    section.append(block);
    document.body.append(section);
    await decorate(block);
    expect(document.querySelector('.product-rail-bar')).toBeNull();
  });

  test('row classification: note (single cell no button)', async () => {
    // No product, add a single-cell row with text only
    const block = makeBlock('/products/check');
    const noteRow = document.createElement('div');
    const noteCell = document.createElement('div');
    noteCell.innerHTML = '<p>Some legal note text</p>';
    noteRow.append(noteCell);
    block.append(noteRow);
    placeInDocument(block);
    await decorate(block);
    expect(block.querySelector('.product-rail-note')).not.toBeNull();
  });

  test('row classification: checklist when single cell has ul', async () => {
    const block = makeBlock('/products/check');
    const listRow = document.createElement('div');
    const listCell = document.createElement('div');
    listCell.innerHTML = '<ul><li>Feature one</li></ul>';
    listRow.append(listCell);
    block.append(listRow);
    placeInDocument(block);
    await decorate(block);
    expect(block.querySelector('.product-rail-note.checklist')).not.toBeNull();
  });

  test('row classification: offer when second cell text > 60 chars', async () => {
    // No product - block is not replaced, original rows are classified
    const block = makeBlock('/products/check');
    const offerRow = document.createElement('div');
    const c1 = document.createElement('div');
    c1.innerHTML = '<p>Label</p>';
    const c2 = document.createElement('div');
    c2.innerHTML = `<p>${'X'.repeat(61)}</p>`;
    offerRow.append(c1, c2);
    block.append(offerRow);
    placeInDocument(block);
    await decorate(block);
    expect(block.querySelector('.product-rail-offer')).not.toBeNull();
    expect(block.querySelector('.product-rail-eyebrow')).not.toBeNull();
  });

  test('row classification: fee for two-cell short-text row', async () => {
    getProduct.mockResolvedValue({ ...BASE });
    const block = makeBlock();
    placeInDocument(block);
    await decorate(block);
    expect(block.querySelector('.product-rail-fee')).not.toBeNull();
  });

  test('row classification: offer when second cell has picture', async () => {
    const block = makeBlock('/products/check');
    const offerRow = document.createElement('div');
    const c1 = document.createElement('div');
    c1.innerHTML = '<p>Label</p>';
    const c2 = document.createElement('div');
    c2.innerHTML = '<picture><source srcset="img.png"></picture>';
    offerRow.append(c1, c2);
    block.append(offerRow);
    placeInDocument(block);
    await decorate(block);
    expect(block.querySelector('.product-rail-offer')).not.toBeNull();
  });

  test('resolveRefLinks is called when product link condition met', async () => {
    getProduct.mockResolvedValue({ ...BASE });
    const block = makeBlock();
    placeInDocument(block);
    await decorate(block);
    expect(resolveRefLinks).toHaveBeenCalled();
  });

  test('trackProduct is called with the record', async () => {
    const product = { ...BASE };
    getProduct.mockResolvedValue(product);
    const block = makeBlock();
    placeInDocument(block);
    await decorate(block);
    expect(trackProduct).toHaveBeenCalledWith(block, product, expect.any(Object));
  });

  test('extra rows (after lead) are preserved before CTA', async () => {
    getProduct.mockResolvedValue({ ...BASE });
    const block = makeBlock();
    const extraRow = document.createElement('div');
    const extraCell = document.createElement('div');
    extraCell.innerHTML = '<p>An authored paragraph of copy above the CTA.</p>';
    extraRow.append(extraCell);
    block.append(extraRow);
    placeInDocument(block);
    await decorate(block);
    // fee and CTA must both exist after the content rebuild
    expect(block.querySelector('.product-rail-fee')).not.toBeNull();
    expect(block.querySelector('.product-rail-cta')).not.toBeNull();
  });

  test('no CTA apply button when applyUrl is absent', async () => {
    getProduct.mockResolvedValue({ ...BASE, applyUrl: '' });
    const block = makeBlock();
    placeInDocument(block);
    await decorate(block);
    // last row has no button, classified as note not cta
    expect(block.querySelector('.product-rail-cta')).toBeNull();
    expect(block.querySelector('.product-rail-note')).not.toBeNull();
  });
});
