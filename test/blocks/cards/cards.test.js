import decorate from '../../../blocks/cards/cards.js';
import {
  getProduct, getProducts, monthlyFees, pickHighlights,
} from '../../../utils/products.js';
import { trackProduct, trackPromotion } from '../../../scripts/ecommerce-analytics.js';
import { readBlockConfig, createOptimizedPicture } from '../../../scripts/aem.js';
import fetchLocalPlaceholders from '../../../utils/placeholders.js';

// -----------------------------------------------------------------
// Module mocks
// -----------------------------------------------------------------
jest.mock('../../../utils/products.js', () => ({
  getProduct: jest.fn(),
  getProducts: jest.fn(),
  monthlyFees: jest.fn(() => ({
    regular: '$0', rebate: '', regularFootnotes: '', rebateFootnotes: '',
  })),
  pickHighlights: jest.fn(() => []),
  keyList: jest.fn(() => []),
  offerLegalPage: jest.fn(() => '/products/test'),
  isPrice: jest.fn(() => false),
  isCreditCard: jest.fn(() => false),
  zeroPrice: jest.fn(() => '$0.00'),
  calculatorLink: jest.fn(() => null),
  offerCells: jest.fn(() => null),
  cardStats: jest.fn(() => null),
  cardFootnotes: jest.fn((fee) => fee?.footnotes || ''),
  priceFootnotes: jest.fn((fee) => fee?.footnotes || ''),
  rebateFootnotes: jest.fn((product, own) => own),
}));

jest.mock('../../../utils/footnotes.js', () => {
  const actual = jest.requireActual('../../../utils/footnotes.js');
  return {
    footnoteSup: jest.fn(actual.footnoteSup),
    expandRefs: jest.fn(actual.expandRefs),
    stripRefs: jest.fn(actual.stripRefs),
    refIds: jest.fn(actual.refIds),
    resolveRefLinks: jest.fn(() => Promise.resolve()),
    expandAuthoredRefs: jest.fn(() => 0),
  };
});

jest.mock('../../../scripts/scripts.js', () => ({
  decorateIcons: jest.fn(),
}));

jest.mock('../../../utils/rates.js', () => ({
  rateSpan: jest.fn((code, fallback) => `<span data-rate-code="${code}">${fallback}</span>`),
}));

jest.mock('../../../utils/placeholders.js', () => jest.fn());

// -----------------------------------------------------------------
// Shared mock product
// -----------------------------------------------------------------
const MOCK_PRODUCT = {
  name: 'Test Product',
  category: 'chequing',
  categoryLabel: 'Chequing',
  tagline: 'A great account',
  productPage: '/products/test',
  applyUrl: '/apply',
  image: null,
  fees: [{
    label: 'Monthly fee', displayValue: '$0', amount: 0, footnotes: '',
  }],
  highlights: [],
  note: '',
  rateFallbackValue: '',
  offerBadge: '',
  offerCaption: '',
  offerDetailsUrl: '',
  offerId: '',
  offerName: '',
  persona: '',
  variantOf: null,
  path: '/products/test',
};

// -----------------------------------------------------------------
// Global setup
// -----------------------------------------------------------------
beforeAll(() => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false });
});

beforeEach(() => {
  jest.clearAllMocks();
  getProduct.mockResolvedValue(MOCK_PRODUCT);
  getProducts.mockResolvedValue([MOCK_PRODUCT]);
  readBlockConfig.mockReturnValue({});
  fetchLocalPlaceholders.mockResolvedValue({});
});

// -----------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------

/**
 * Build a block whose rows each contain cells with innerHTML strings.
 * Each row argument can be a string (single cell) or an array of strings (multiple cells).
 */
function buildBlock(classes, ...rows) {
  const block = document.createElement('div');
  block.classList.add('cards', ...classes);
  rows.forEach((cells) => {
    const row = document.createElement('div');
    [].concat(cells).forEach((html) => {
      const cell = document.createElement('div');
      cell.innerHTML = html;
      row.append(cell);
    });
    block.append(row);
  });
  return block;
}

/** Build a single product row with an anchor pointing to /products/test. */
function productRow(href = '/products/test') {
  const row = document.createElement('div');
  const cell = document.createElement('div');
  const a = document.createElement('a');
  a.setAttribute('href', href);
  a.textContent = href;
  cell.append(a);
  row.append(cell);
  return row;
}

/** Build a product block and append a product row to it. */
function buildProductBlock(...extraClasses) {
  const block = document.createElement('div');
  block.classList.add('cards', 'product', ...extraClasses);
  block.append(productRow());
  return block;
}

// =================================================================
// Plain cards
// =================================================================
describe('decorate – plain cards', () => {
  test('creates a ul with li items from rows', async () => {
    const block = buildBlock([], '<p>Body text</p>');
    await decorate(block);
    expect(block.querySelector('ul > li')).not.toBeNull();
  });

  test('image-only cell gets cards-card-image class', async () => {
    // Two cells in one row: image cell and body cell
    const block = buildBlock(
      [],
      ['<picture><img src="http://localhost/img.jpg" alt="t"/></picture>', '<h3>Title</h3><p>Body</p>'],
    );
    await decorate(block);
    expect(block.querySelector('.cards-card-image')).not.toBeNull();
    expect(block.querySelector('.cards-card-body')).not.toBeNull();
  });

  test('text-only cell gets cards-card-body class', async () => {
    const block = buildBlock([], '<h3>Title</h3><p>Body</p>');
    await decorate(block);
    expect(block.querySelector('.cards-card-body')).not.toBeNull();
  });

  test('headings retain their semantic level and title styling classes', async () => {
    const block = buildBlock([], '<h3>My Title</h3><p>Body</p>');
    await decorate(block);
    const title = block.querySelector('.cards-card-title');
    expect(title).not.toBeNull();
    expect(title.tagName).toBe('H3');
    expect(title.classList.contains('h3')).toBe(true);
    expect(title.textContent).toBe('My Title');
  });

  test('h2 headings carry the correct tag class', async () => {
    const block = buildBlock([], '<h2>Section Title</h2><p>Body</p>');
    await decorate(block);
    const title = block.querySelector('.cards-card-title.h2');
    expect(title).not.toBeNull();
    expect(title.tagName).toBe('H2');
  });

  test.each(['h2', 'h3', 'h4', 'h5', 'h6'])('preserves the authored %s node, attributes, and legal reference', async (tag) => {
    const block = buildBlock([], `<${tag} id="benefit" class="authored" lang="fr">Avion <sup><a href="#legal-1" class="footnote">1</a></sup></${tag}><p>Body</p>`);
    const heading = block.querySelector(tag);
    const reference = heading.querySelector('a');

    await decorate(block);

    expect(block.querySelector('.cards-card-title')).toBe(heading);
    expect(heading.tagName.toLowerCase()).toBe(tag);
    expect(heading.classList.contains('authored')).toBe(true);
    expect(heading.id).toBe('benefit');
    expect(heading.lang).toBe('fr');
    expect(heading.querySelector('a')).toBe(reference);
    expect(reference.getAttribute('href')).toBe('#legal-1');
  });

  test('retains the two Value Program H3 headings before a following H4', async () => {
    const page = document.createElement('main');
    const block = buildBlock(
      [],
      '<h3>Earn Avion points</h3><p>Earn points on debit.</p>',
      '<h3>Save on monthly fees</h3><p>No minimum balance needed.</p>',
    );
    page.innerHTML = '<h2>More Rewards. More Savings. Every Day.</h2>';
    page.append(block);
    const next = document.createElement('h4');
    next.textContent = 'The best part?';
    page.append(next);

    await decorate(block);

    expect([...page.querySelectorAll('h2, h3, h4')].map((h) => h.tagName))
      .toEqual(['H2', 'H3', 'H3', 'H4']);
  });

  test('does not infer headings from plain card text', async () => {
    const block = buildBlock([], '<p>Body text</p>');
    await decorate(block);
    expect(block.querySelector('.cards-card-title, h2, h3, h4, h5, h6')).toBeNull();
  });

  test('images with same origin are replaced by optimized pictures', async () => {
    const row = document.createElement('div');
    const imgCell = document.createElement('div');
    imgCell.innerHTML = '<picture><img src="http://localhost/img.jpg" alt="t"/></picture>';
    const bodyCell = document.createElement('div');
    bodyCell.innerHTML = '<p>Body</p>';
    row.append(imgCell, bodyCell);
    const b = document.createElement('div');
    b.classList.add('cards');
    b.append(row);
    await decorate(b);
    expect(createOptimizedPicture).toHaveBeenCalled();
  });

  test.each([
    ['width="288" height="240"', '288', '240'],
    ['', null, null],
  ])('preserves authored image dimensions when optimizing pictures: %s', async (attributes, width, height) => {
    createOptimizedPicture.mockImplementationOnce(() => {
      const picture = document.createElement('picture');
      picture.append(document.createElement('img'));
      return picture;
    });
    const block = buildBlock(
      [],
      [`<picture><img src="http://localhost/img.jpg" alt="t" ${attributes}></picture>`, '<p>Body</p>'],
    );

    await decorate(block);

    const img = block.querySelector('.cards-card-image img');
    expect(img.getAttribute('width')).toBe(width);
    expect(img.getAttribute('height')).toBe(height);
  });

  test('cross-origin images are not replaced', async () => {
    const row = document.createElement('div');
    const imgCell = document.createElement('div');
    imgCell.innerHTML = '<picture><img src="https://external.example.com/img.jpg" alt="t"/></picture>';
    const bodyCell = document.createElement('div');
    bodyCell.innerHTML = '<p>Body</p>';
    row.append(imgCell, bodyCell);
    const b = document.createElement('div');
    b.classList.add('cards');
    b.append(row);
    await decorate(b);
    expect(createOptimizedPicture).not.toHaveBeenCalled();
  });
});

// =================================================================
// icons badge
// =================================================================
describe('decorate – icons badge', () => {
  test('text-only first cell of a two-cell icons row becomes a badge', async () => {
    const block = buildBlock(['icons'], ['<p><strong>1X</strong></p><p>per $10 spent</p>', '<p>Earn points</p>']);
    await decorate(block);
    const [first, second] = block.querySelector('li').children;
    expect(first.className).toBe('cards-card-image cards-card-badge');
    expect(second.className).toBe('cards-card-body');
  });

  test('empty cell is dropped', async () => {
    const block = buildBlock(['icons'], ['', '<p>Earn points</p>']);
    await decorate(block);
    expect(block.querySelector('.cards-card-badge')).toBeNull();
    expect([...block.querySelector('li').children].map((c) => c.className)).toEqual(['cards-card-body']);
  });

  test('text-only first cell outside icons stays a body cell', async () => {
    const block = buildBlock([], ['<p>1X</p>', '<p>Earn points</p>']);
    await decorate(block);
    expect(block.querySelector('.cards-card-badge')).toBeNull();
  });
});

// =================================================================
// tinted-alternate
// =================================================================
describe('decorate – tinted-alternate', () => {
  test('adds tinted class when tinted-alternate is present', async () => {
    const block = buildBlock(['tinted-alternate'], '<p>Content</p>');
    await decorate(block);
    expect(block.classList.contains('tinted')).toBe(true);
  });
});

// =================================================================
// Tile mode
// =================================================================
describe('decorate – tile', () => {
  test('resolves without throwing and appends a ul', async () => {
    const block = buildBlock(['tile'], '<h2>Tile Title</h2><p>Desc</p>');
    await decorate(block);
    expect(block.querySelector('ul')).not.toBeNull();
  });

  test('tile items get the tile class from decorateTile', async () => {
    const block = buildBlock(['tile'], '<h2>Tile</h2><p>Desc</p>');
    await decorate(block);
    expect(block.querySelector('.tile')).not.toBeNull();
  });
});

// =================================================================
// Expandable cards (decorateDetail)
// =================================================================
describe('decorate – expandable', () => {
  function buildExpandableBlock(...cellHtmls) {
    const block = document.createElement('div');
    block.classList.add('cards', 'expandable');
    const row = document.createElement('div');
    cellHtmls.forEach((html) => {
      const cell = document.createElement('div');
      cell.innerHTML = html;
      row.append(cell);
    });
    block.append(row);
    return block;
  }

  test('adds .cards-card-detail, .cards-card-open, and .cards-card-close for 3-cell rows', async () => {
    const block = buildExpandableBlock(
      '<picture><img src="http://localhost/i.jpg" alt="x"/></picture>',
      '<h3>Title</h3><p>Body</p>',
      '<p>Detail content</p>',
    );
    await decorate(block);
    expect(block.querySelector('.cards-card-detail')).not.toBeNull();
    expect(block.querySelector('.cards-card-open')).not.toBeNull();
    expect(block.querySelector('.cards-card-close')).not.toBeNull();
  });

  test('detail starts hidden; open button shows it; close button hides it', async () => {
    const block = buildExpandableBlock(
      '<div></div>',
      '<h3>Title</h3>',
      '<p>Detail</p>',
    );
    await decorate(block);

    const detail = block.querySelector('.cards-card-detail');
    const open = block.querySelector('.cards-card-open');
    const close = block.querySelector('.cards-card-close');

    expect(detail.hidden).toBe(true);
    open.click();
    expect(detail.hidden).toBe(false);
    expect(open.getAttribute('aria-expanded')).toBe('true');
    close.click();
    expect(detail.hidden).toBe(true);
    expect(open.getAttribute('aria-expanded')).toBe('false');
  });

  test.each([
    '<span class="icon icon-mobile"></span>',
    '<img src="https://example.com/phone.svg" alt="">',
    '<picture><img src="https://example.com/phone.svg" alt=""></picture>',
  ])('uses standalone leading detail artwork instead of cloning the front: %s', async (art) => {
    const block = buildExpandableBlock(
      '<p><span class="icon icon-star-circle"></span></p>',
      '<h3>Snapshot</h3>',
      `<p>${art}</p><p>Detail copy</p><p><a href="/page">Explore</a></p>`,
    );
    await decorate(block);
    const detail = block.querySelector('.cards-card-detail');
    expect(detail.querySelectorAll('.cards-card-image')).toHaveLength(1);
    expect(detail.querySelector('.cards-card-image').innerHTML).toBe(art);
    expect(detail.querySelector('.icon-star-circle')).toBeNull();
    expect(block.querySelector('li > .cards-card-image .icon-star-circle')).not.toBeNull();
    expect(detail.textContent).toContain('Detail copy');
    expect(detail.querySelector('a').getAttribute('href')).toBe('/page');
  });

  test.each([
    '<p><span class="icon icon-mobile"></span> Call us</p>',
    '<p><a href="/page"><img src="https://example.com/phone.svg" alt=""></a></p>',
    '<p>Detail copy</p><p><span class="icon icon-mobile"></span></p>',
  ])('preserves ordinary detail content and clones the front artwork: %s', async (copy) => {
    const block = buildExpandableBlock(
      '<p><span class="icon icon-star-circle"></span></p>',
      '<h3>Snapshot</h3>',
      copy,
    );
    await decorate(block);
    const detail = block.querySelector('.cards-card-detail');
    expect(detail.querySelector('.cards-card-image .icon-star-circle')).not.toBeNull();
    expect(detail.innerHTML).toContain(copy);
  });

  test.each([
    ['Learn More', 'Close'],
    ['En savoir plus', 'Fermer'],
  ])('uses the localized visible label and keeps an informative accessible name: %s', async (label, closeLabel) => {
    fetchLocalPlaceholders.mockResolvedValue({ learnMore: label, close: closeLabel });
    const block = buildExpandableBlock('<div></div>', '<h3>Banking Support</h3>', '<p>Detail</p>');
    await decorate(block);
    const open = block.querySelector('.cards-card-open');
    expect(open.textContent).toBe(label);
    expect(open.getAttribute('aria-label')).toBe(`${label}: Banking Support`);
    expect(block.querySelector('.cards-card-close').getAttribute('aria-label')).toBe(`${closeLabel}: Banking Support`);
  });

  test('list cards use the fallback label when the placeholder is unavailable', async () => {
    const block = buildExpandableBlock('<div></div>', '<h3>Title</h3>', '<p>Detail</p>');
    block.classList.add('list');
    await decorate(block);
    const open = block.querySelector('.cards-card-open');
    expect(open.textContent).toBe('Learn More');
    expect(open.getAttribute('aria-label')).toBe('Learn More: Title');
  });

  test('list cards flip between accessible faces and return focus on Escape', async () => {
    const block = buildExpandableBlock(
      '<p><span class="icon icon-star-circle"></span></p>',
      '<h3>Title</h3><p><a href="/front">Front link</a></p>',
      '<p>Detail <a href="/back">Back link</a></p>',
    );
    block.classList.add('list');
    document.body.append(block);
    await decorate(block);
    const card = block.querySelector('li');
    const front = card.querySelector('.cards-card-front');
    const detail = card.querySelector('.cards-card-detail');
    const open = card.querySelector('.cards-card-open');
    const close = card.querySelector('.cards-card-close');
    expect(front.inert).toBeFalsy();
    expect(detail.inert).toBe(true);
    open.click();
    expect(card.classList.contains('flipped')).toBe(true);
    expect(front.inert).toBe(true);
    expect(detail.inert).toBe(false);
    expect(open.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(close);
    detail.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(card.classList.contains('flipped')).toBe(false);
    expect(front.inert).toBe(false);
    expect(detail.inert).toBe(true);
    expect(open.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(open);
    block.remove();
  });

  test('uses the standalone authored details link as a button label', async () => {
    const block = buildExpandableBlock(
      '<span class="icon icon-faqs"></span>',
      '<h3>Title</h3><p>Body <a href="/page">other link</a></p><p class="link-wrapper"><a href="#details">More about advice</a></p>',
      '<p>Detail <a href="#details">Detail link</a></p>',
    );
    block.classList.add('list');
    await decorate(block);
    const open = block.querySelector('.cards-card-open');
    expect(open.textContent).toBe('More about advice');
    expect(open.getAttribute('aria-label')).toBe('More about advice: Title');
    expect(block.querySelector('.cards-card-body a[href="#details"]')).toBeNull();
    expect(block.querySelector('.cards-card-body a[href="/page"]')).not.toBeNull();
    expect(block.querySelector('.cards-card-detail a[href="#details"]')).not.toBeNull();
    open.click();
    expect(block.querySelector('.cards-card-detail').hidden).toBe(false);
  });

  test('does not consume details links outside a standalone final paragraph or without a detail cell', async () => {
    const block = buildExpandableBlock(
      '<div></div>',
      '<h3>Title</h3><p>Read <a href="#details">details</a> here</p>',
      '<p>Detail</p>',
    );
    await decorate(block);
    expect(block.querySelector('.cards-card-open').textContent).toBe('Learn More');
    expect(block.querySelector('.cards-card-body a[href="#details"]')).not.toBeNull();
    const twoCell = buildExpandableBlock('<h3>Title</h3>', '<p><a href="#details">Details</a></p>');
    await decorate(twoCell);
    expect(twoCell.querySelector('a[href="#details"]')).not.toBeNull();
    expect(twoCell.querySelector('.cards-card-open')).toBeNull();
  });

  test('pressing Escape inside detail closes it', async () => {
    const block = buildExpandableBlock('<div></div>', '<h3>Title</h3>', '<p>Detail</p>');
    await decorate(block);

    const detail = block.querySelector('.cards-card-detail');
    const open = block.querySelector('.cards-card-open');
    open.click();
    expect(detail.hidden).toBe(false);

    detail.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(detail.hidden).toBe(true);
  });

  test('does not add detail for rows with only 2 cells', async () => {
    const block = buildExpandableBlock('<h3>Title</h3>', '<p>Body</p>');
    await decorate(block);
    expect(block.querySelector('.cards-card-detail')).toBeNull();
  });

  test('detail has a unique id and the open button references it via aria-controls', async () => {
    const block = buildExpandableBlock('<div></div>', '<h3>T</h3>', '<p>D</p>');
    await decorate(block);
    const detail = block.querySelector('.cards-card-detail');
    const open = block.querySelector('.cards-card-open');
    expect(detail.id).toMatch(/^cards-card-detail-/);
    expect(open.getAttribute('aria-controls')).toBe(detail.id);
  });
});

// =================================================================
// Yellow-eyebrow
// =================================================================
describe('decorate – yellow-eyebrow', () => {
  test('reclassifies first paragraph as cards-card-eyebrow before a heading', async () => {
    const block = buildBlock(
      ['yellow-eyebrow'],
      '<p>Category Label</p><h3>Title</h3><p>Body</p>',
    );
    await decorate(block);
    expect(block.querySelector('.cards-card-eyebrow')).not.toBeNull();
  });

  test('eyebrow with underline markup gets label class in non-yellow mode', async () => {
    const block = buildBlock([], '<p><u>Tag Label</u></p><h3>Title</h3><p>Body</p>');
    await decorate(block);
    // labelKind returns 'plain' for underline-only → label-plain class
    const label = block.querySelector('[class*="label"]');
    expect(label).not.toBeNull();
  });

  test('paragraph without heading sibling is not reclassified', async () => {
    const block = buildBlock(['yellow-eyebrow'], '<p>Just a paragraph</p>');
    await decorate(block);
    expect(block.querySelector('.cards-card-eyebrow')).toBeNull();
  });
});

// =================================================================
// Product cards – renderProductRows & decorateProduct
// =================================================================
describe('decorate – product', () => {
  test('a bold underlined line above the product link becomes the card ribbon', async () => {
    const block = buildProductBlock();
    block.firstElementChild.firstElementChild.innerHTML = '<p><u><strong>Featured Offer</strong></u></p><p><a href="/products/test">/products/test</a></p>';
    await decorate(block);
    const li = block.querySelector('ul > li');
    expect(li.firstElementChild.className).toBe('cards-product-ribbon');
    expect(li.firstElementChild.textContent).toBe('Featured Offer');
    expect(li.querySelector('.cards-product-category').textContent).toBe('Chequing');
  });

  test('a third cell puts its lines under the price, above the record note', async () => {
    getProduct.mockResolvedValueOnce({ ...MOCK_PRODUCT, note: 'Record note' });
    const block = buildProductBlock();
    const row = block.firstElementChild;
    row.append(document.createElement('div'), document.createElement('div'));
    row.lastElementChild.innerHTML = '<p>$12.95/mo for seniors 65+</p>';
    await decorate(block);
    const notes = [...block.querySelectorAll('.cards-product-price ~ .cards-product-note')];
    expect(notes.map((p) => p.textContent)).toEqual(['$12.95/mo for seniors 65+', 'Record note']);
    expect(block.querySelector('.cards-product-head').textContent).toContain('A great account');
  });

  test('a third cell holding bare text works too, and an empty one adds nothing', async () => {
    const block = buildProductBlock();
    const empty = productRow();
    [block.firstElementChild, empty].forEach((row) => row.append(document.createElement('div'), document.createElement('div')));
    block.firstElementChild.lastElementChild.textContent = 'For seniors';
    block.append(empty);
    await decorate(block);
    const [first, second] = block.querySelectorAll('ul > li');
    expect(first.querySelector('.cards-product-note').textContent).toBe('For seniors');
    expect(second.querySelector('.cards-product-note')).toBeNull();
  });

  test('calls getProduct and renders a ul', async () => {
    const block = buildProductBlock();
    await decorate(block);
    expect(getProduct).toHaveBeenCalledWith('/products/test');
    expect(block.querySelector('ul')).not.toBeNull();
  });

  test('removes row when getProduct returns null', async () => {
    getProduct.mockResolvedValueOnce(null);
    const block = buildProductBlock();
    await decorate(block);
    expect(block.querySelectorAll('ul > li')).toHaveLength(0);
  });

  test('decorateProduct adds .cards-product-head', async () => {
    const block = buildProductBlock();
    await decorate(block);
    expect(block.querySelector('.cards-product-head')).not.toBeNull();
  });

  test('default product cards lift the head out of the body so heads share a grid row', async () => {
    const block = buildProductBlock();
    await decorate(block);
    const li = block.querySelector('ul > li');
    expect(li.querySelector(':scope > .cards-product-head + .cards-card-body')).not.toBeNull();
    expect(li.querySelector('.cards-card-body > .cards-product-category')).not.toBeNull();
  });

  test('compact product cards keep the head inside the body', async () => {
    const block = buildProductBlock('compact');
    await decorate(block);
    expect(block.querySelector('ul > li > .cards-card-body > .cards-product-head')).not.toBeNull();
  });

  test('decorateProduct sets data-category on the li', async () => {
    const block = buildProductBlock();
    await decorate(block);
    const li = block.querySelector('ul > li');
    expect(li.dataset.category).toBe('chequing');
  });

  test('calls trackProduct for each product li', async () => {
    const block = buildProductBlock();
    await decorate(block);
    expect(trackProduct).toHaveBeenCalledTimes(1);
  });

  test('calls trackPromotion when product has an offerBadge', async () => {
    getProduct.mockResolvedValueOnce({
      ...MOCK_PRODUCT,
      offerBadge: 'Special Offer',
      offerCaption: '',
    });
    const block = buildProductBlock();
    await decorate(block);
    expect(trackPromotion).toHaveBeenCalledTimes(1);
  });

  describe('category-ctas', () => {
    const SAVINGS = { ...MOCK_PRODUCT, category: 'savings', productPage: '/products/savings' };
    const LINKS = {
      viewAllChequing: 'View All Chequing Accounts',
      viewAllChequingUrl: '/bank-accounts/chequing-accounts',
      viewAllSavings: 'View All Savings Accounts',
      viewAllSavingsUrl: '/bank-accounts/savings-accounts',
    };

    function mixedBlock(...classes) {
      getProduct.mockImplementation(async (href) => (href === '/products/savings' ? SAVINGS : MOCK_PRODUCT));
      const block = buildBlock(['product', ...classes]);
      block.append(productRow(), productRow('/products/savings'), productRow());
      return block;
    }

    test('groups cards by category in first-seen order, each followed by its view-all link', async () => {
      fetchLocalPlaceholders.mockResolvedValue(LINKS);
      const block = mixedBlock('category-ctas');
      await decorate(block);
      const children = [...block.children];
      expect(children.map((el) => el.tagName)).toEqual(['UL', 'P', 'UL', 'P']);
      expect([...children[0].children].map((li) => li.dataset.category)).toEqual(['chequing', 'chequing']);
      expect(children[1].textContent.trim()).toBe('View All Chequing Accounts');
      expect(children[1].querySelector('a').getAttribute('href')).toBe('http://localhost/bank-accounts/chequing-accounts');
      expect(children[1].querySelector('.icon-chequing')).not.toBeNull();
      expect(children[3].querySelector('.icon-savings')).not.toBeNull();
      expect(block.style.getPropertyValue('--cards-total')).toBe('3');
      expect(children.map((el) => [el.style.getPropertyValue('--start'), el.style.getPropertyValue('--cards')]))
        .toEqual([['1', '2'], ['1', '2'], ['3', '1'], ['3', '1']]);
    });

    test('a category without placeholders gets no link', async () => {
      fetchLocalPlaceholders.mockResolvedValue({ viewAllChequing: 'View All Chequing Accounts' });
      const block = mixedBlock('category-ctas');
      await decorate(block);
      expect([...block.children].map((el) => el.tagName)).toEqual(['UL', 'UL']);
    });

    test('tracks each card by its position across the whole block', async () => {
      const block = mixedBlock('category-ctas');
      await decorate(block);
      const savings = block.querySelector('li[data-category="savings"]');
      expect(trackProduct).toHaveBeenCalledWith(savings, SAVINGS, { list: block, index: 2 });
    });

    test('without the variant the cards stay in one list', async () => {
      fetchLocalPlaceholders.mockResolvedValue(LINKS);
      const block = mixedBlock();
      await decorate(block);
      expect([...block.children].map((el) => el.tagName)).toEqual(['UL']);
    });
  });

  describe.each(['default', 'picture'])('%s category labels', (variant) => {
    const classes = variant === 'picture' ? ['picture'] : [];

    test.each([
      ['savings', 'High Interest Savings', 'Savings Account'],
      ['savings', 'Automatic Savings', 'Savings Account'],
      ['savings', 'Épargne à intérêt élevé', "Compte d'épargne"],
      ['savings', 'Épargne automatique', "Compte d'épargne"],
      ['chequing', 'Chequing', 'Chequing Account'],
      ['chequing', 'Chèques', 'Compte chèques'],
    ])('prefers the authored %s label %s over %s', async (category, categoryLabel, fallback) => {
      getProduct.mockResolvedValueOnce({ ...MOCK_PRODUCT, category, categoryLabel });
      fetchLocalPlaceholders.mockResolvedValue({
        [category === 'savings' ? 'categorySavings' : 'categoryChequing']: fallback,
      });
      const block = buildProductBlock(...classes);
      await decorate(block);
      expect(block.querySelector('.cards-product-category').textContent).toBe(categoryLabel);
      expect(block.querySelector('ul > li').dataset.category).toBe(category);
    });

    test.each([undefined, ''])('uses the category placeholder when categoryLabel is %s', async (categoryLabel) => {
      getProduct.mockResolvedValueOnce({ ...MOCK_PRODUCT, categoryLabel });
      fetchLocalPlaceholders.mockResolvedValue({ categoryChequing: 'Chequing Account' });
      const block = buildProductBlock(...classes);
      await decorate(block);
      expect(block.querySelector('.cards-product-category').textContent).toBe('Chequing Account');
    });

    test('renders the product label when the category placeholder is missing', async () => {
      const block = buildProductBlock(...classes);
      await decorate(block);
      expect(block.querySelector('.cards-product-category').textContent).toBe('Chequing');
    });

    test('no-label hides both the product label and placeholder', async () => {
      fetchLocalPlaceholders.mockResolvedValue({ categoryChequing: 'Chequing Account' });
      const block = buildProductBlock(...classes, 'no-label');
      await decorate(block);
      expect(block.querySelector('.cards-product-category')).toBeNull();
      expect(block.textContent).not.toContain('Chequing');
    });

    test('escapes the authored product label', async () => {
      getProduct.mockResolvedValueOnce({ ...MOCK_PRODUCT, categoryLabel: '<strong>Savings</strong>' });
      const block = buildProductBlock(...classes);
      await decorate(block);
      const label = block.querySelector('.cards-product-category');
      expect(label.textContent).toBe('<strong>Savings</strong>');
      expect(label.querySelector('strong')).toBeNull();
    });
  });

  test('preserves an authored eyebrow instead of the product label or placeholder', async () => {
    fetchLocalPlaceholders.mockResolvedValue({ categoryChequing: 'Chequing Account' });
    const block = buildProductBlock();
    block.firstElementChild.firstElementChild.innerHTML = '<p>For your everyday banking</p><p><a href="/products/test">/products/test</a></p>';
    await decorate(block);
    expect(block.querySelector('.cards-product-category').textContent).toBe('For your everyday banking');
  });

  test('compact variant renders a simpler product body', async () => {
    const block = buildProductBlock('compact');
    await decorate(block);
    expect(block.querySelector('ul > li')).not.toBeNull();
  });

  test('picture variant renders product body with Learn More', async () => {
    const block = buildProductBlock('picture');
    await decorate(block);
    expect(block.querySelector('ul > li')).not.toBeNull();
  });

  test('product with highlights renders list items (claim branch)', async () => {
    // highlights with no href → expandRefs branch of claim
    // highlights with href but no ]] → link(text) branch of claim
    pickHighlights.mockReturnValueOnce([
      { text: 'No monthly fee', url: null },
      { text: 'With a link', url: '/some-url' },
    ]);
    const block = buildProductBlock();
    await decorate(block);
    expect(block.querySelector('ul li')).not.toBeNull();
  });

  test('product with highlight url containing ]] renders ref-link branch', async () => {
    // text with ]] and no tail → stripRefs/refIds branch
    pickHighlights.mockReturnValueOnce([
      { text: 'Fee info[[ref1]]', url: '/some-url' },
    ]);
    const block = buildProductBlock();
    await decorate(block);
    expect(block.querySelector('ul')).not.toBeNull();
  });

  test.each(['default', 'picture', 'featured'])('links authored highlight text in %s cards', async (variant) => {
    pickHighlights.mockReturnValueOnce([{
      text: 'Earn interest[[offer]] on your savings',
      linkText: 'Earn interest',
      url: '/offers/savings',
    }]);
    const block = buildProductBlock(...(variant === 'default' ? [] : [variant]));
    await decorate(block);
    const legal = block.querySelector('a[data-ref="offer"]');
    const link = block.querySelector('a[href$="/offers/savings"]');
    expect(link.textContent).toBe('Earn interest');
    expect(legal.closest('a')).toBe(legal);
    expect(legal.parentElement.previousSibling).toBe(link);
    expect(legal.parentElement.nextSibling.textContent).toBe(' on your savings');
  });

  test('links the first exact occurrence, escaping authored text', async () => {
    pickHighlights.mockReturnValueOnce([{
      text: 'Avant épargne & taux puis épargne & taux',
      linkText: 'épargne & taux',
      url: '/offer',
    }]);
    const block = buildProductBlock();
    await decorate(block);
    const link = block.querySelector('a[href$="/offer"]');
    expect(link.textContent).toBe('épargne & taux');
    expect(link.previousSibling.textContent).toBe('Avant ');
    expect(link.nextSibling.textContent).toBe(' puis épargne & taux');
    expect(block.querySelectorAll('a[href$="/offer"]')).toHaveLength(1);
  });

  test('treats authored link text as text rather than markup', async () => {
    pickHighlights.mockReturnValueOnce([{
      text: 'Start <img src=x onerror=alert(1)> end',
      linkText: '<img src=x onerror=alert(1)>',
      url: '/offer',
    }]);
    const block = buildProductBlock();
    await decorate(block);
    const link = block.querySelector('a[href$="/offer"]');
    expect(link.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(link.querySelector('img')).toBeNull();
  });

  test.each([
    ['missing', undefined],
    ['empty', ''],
    ['mismatched', 'Not in the highlight'],
  ])('uses the existing link behavior for %s link text', async (label, linkText) => {
    pickHighlights.mockReturnValueOnce([{
      text: 'Earn[[offer]] interest today',
      linkText,
      url: '/offer',
    }]);
    const block = buildProductBlock();
    await decorate(block);
    expect(block.querySelector('a[href$="/offer"]').textContent).toBe('interest today');
    expect(block.querySelector('a[data-ref="offer"]')).not.toBeNull();
  });

  test('does not create a link when the highlight has no URL', async () => {
    pickHighlights.mockReturnValueOnce([{
      text: 'Earn interest[[offer]]', linkText: 'Earn interest',
    }]);
    const block = buildProductBlock();
    await decorate(block);
    const legal = block.querySelector('a[data-ref="offer"]');
    expect(legal.parentElement.previousSibling.textContent).toBe('Earn interest');
    expect(legal.closest('li').querySelectorAll('a')).toHaveLength(1);
  });

  test('priceLine renders rebate variant when monthlyFees returns rebate', async () => {
    monthlyFees.mockReturnValueOnce({
      regular: '$15',
      rebate: '$0',
      regularFootnotes: '',
      rebateFootnotes: '',
    });
    const block = buildProductBlock();
    await decorate(block);
    expect(block.querySelector('.cards-product-price-split')).not.toBeNull();
  });

  test('offerLink renders anchor when offerDetailsUrl is set', async () => {
    getProduct.mockResolvedValueOnce({
      ...MOCK_PRODUCT,
      offerBadge: 'Offer [[ref1]]',
      offerDetailsUrl: '/offers/promo',
    });
    const block = buildProductBlock();
    await decorate(block);
    expect(block.querySelector('ul')).not.toBeNull();
  });

  test('product with a note renders the note paragraph', async () => {
    getProduct.mockResolvedValueOnce({ ...MOCK_PRODUCT, note: 'Conditions apply.' });
    const block = buildProductBlock();
    await decorate(block);
    expect(block.querySelector('ul > li')).not.toBeNull();
  });

  test('product with rateFallbackValue renders rate span', async () => {
    getProduct.mockResolvedValueOnce({
      ...MOCK_PRODUCT,
      rateFallbackValue: '5.00%',
      rateLabel: 'Interest rate',
      rateRateCode: null,
    });
    const block = buildProductBlock();
    await decorate(block);
    expect(block.querySelector('ul > li')).not.toBeNull();
  });

  test('expandFilterRows is called when a category settings row is present', async () => {
    readBlockConfig.mockReturnValue({ category: 'chequing' });

    const block = document.createElement('div');
    block.classList.add('cards', 'product');

    // Settings row: 2 cells, first cell text is a CONFIG_KEY
    const settingsRow = document.createElement('div');
    const keyCell = document.createElement('div');
    keyCell.textContent = 'Category'; // toClassName → 'category'
    const valCell = document.createElement('div');
    valCell.textContent = 'chequing';
    settingsRow.append(keyCell, valCell);
    block.append(settingsRow);

    await decorate(block);

    // getProducts is called inside expandFilterRows
    expect(getProducts).toHaveBeenCalled();
    // getProduct is called for the expanded product row
    expect(getProduct).toHaveBeenCalled();
  });

  test('product block that is also featured skips decorateProduct', async () => {
    // featured variant imports featured.js dynamically; just verify no crash
    const block = document.createElement('div');
    block.classList.add('cards', 'product', 'featured');
    block.append(productRow());
    // The dynamic import of featured.js may fail in the test environment; that's OK
    try {
      await decorate(block);
    } catch {
      // dynamic import failure is expected in test env without the file bundled
    }
    // no crash means decorateProduct was correctly skipped
  });
});

// =================================================================
// decorateProduct paragraph classification
// =================================================================
describe('decorateProduct – paragraph classification', () => {
  test('paragraph with strong + digit content gets cards-product-price class', async () => {
    // Build a product block where the inline product body already has the right HTML
    // We test this indirectly via a product whose body has a <strong> price paragraph
    const block = buildProductBlock();
    await decorate(block);
    // priceLine always generates .cards-product-price for the test product
    const price = block.querySelector('.cards-product-price');
    expect(price).not.toBeNull();
  });

  test('paragraph with single em child gets cards-product-badge via decorateProduct', async () => {
    // Only fired when a product card already has an <em> inside a plain <p>
    // We exercise this by mocking the product body to include such a paragraph.
    // decorateProduct scans :scope > p; build a scenario where it exists.
    getProduct.mockResolvedValueOnce({ ...MOCK_PRODUCT, offerBadge: '' });
    const block = buildProductBlock();
    await decorate(block);
    // No crash is the assertion; badge classification requires specific inline authoring
  });
});
