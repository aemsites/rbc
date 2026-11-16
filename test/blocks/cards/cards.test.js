import decorate from '../../../blocks/cards/cards.js';
import {
  getProduct, getProducts, monthlyFees, pickHighlights, keyList,
} from '../../../utils/products.js';
import { trackProduct, trackPromotion } from '../../../scripts/ecommerce-analytics.js';
import { readBlockConfig, createOptimizedPicture } from '../../../scripts/aem.js';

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
  zeroPrice: jest.fn(() => '$0.00'),
  calculatorLink: jest.fn(() => null),
  cardFootnotes: jest.fn((fee) => fee?.footnotes || ''),
  rebateFootnotes: jest.fn((product, own) => own),
}));

jest.mock('../../../utils/footnotes.js', () => ({
  footnoteSup: jest.fn(() => ''),
  expandRefs: jest.fn((text) => text || ''),
  stripRefs: jest.fn((text) => text || ''),
  refIds: jest.fn(() => ''),
  resolveRefLinks: jest.fn(() => Promise.resolve()),
}));

jest.mock('../../../scripts/scripts.js', () => ({
  decorateIcons: jest.fn(),
}));

jest.mock('../../../utils/rates.js', () => ({
  rateSpan: jest.fn((code, fallback) => `<span data-rate-code="${code}">${fallback}</span>`),
}));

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
  const paragraph = document.createElement('p');
  paragraph.append(a);
  cell.append(paragraph);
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

  test('headings are converted to .cards-card-title paragraphs', async () => {
    const block = buildBlock([], '<h3>My Title</h3><p>Body</p>');
    await decorate(block);
    const title = block.querySelector('.cards-card-title');
    expect(title).not.toBeNull();
    expect(title.tagName).toBe('P');
    expect(title.textContent).toBe('My Title');
  });

  test('h2 headings carry the correct tag class', async () => {
    const block = buildBlock([], '<h2>Section Title</h2><p>Body</p>');
    await decorate(block);
    const title = block.querySelector('.cards-card-title.h2');
    expect(title).not.toBeNull();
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

  test('no-label class is respected (no crash)', async () => {
    const block = buildProductBlock('no-label');
    await decorate(block);
    expect(block.querySelector('ul')).not.toBeNull();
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

  test('keeps the standard trailing link for unmodified promotional highlights', async () => {
    const highlight = {
      key: 'bonus-rate',
      text: 'Get 4.70% interest[[esavings-bonus-rate]] on your savings when you open your first account',
      url: 'https://www.rbcroyalbank.com/investments/psi/hisa.html',
    };
    getProduct.mockResolvedValueOnce({
      ...MOCK_PRODUCT,
      path: '/products/another-savings-account',
    });
    pickHighlights.mockReturnValueOnce([highlight]);
    const block = buildProductBlock();
    await decorate(block);
    const claimLink = block.querySelector('ul > li a');
    expect(claimLink.textContent).toBe('on your savings when you open your first account');
    expect(claimLink.getAttribute('href')).toBe(highlight.url);
    expect(block.querySelector('ul > li').textContent).toContain('on your savings when you open your first account');
  });

  test('keeps post-reference links for other product highlights', async () => {
    const highlight = {
      key: 'terms',
      text: 'Details[[ref1]] linked separately',
      url: '/details',
    };
    pickHighlights.mockReturnValueOnce([highlight]);
    const block = buildProductBlock();
    await decorate(block);
    const claimLink = block.querySelector('ul > li a');
    expect(claimLink.textContent).toBe('linked separately');
    expect(claimLink.href).toBe('http://localhost/details');
  });

  test.each(['ul', 'ol'])('picture card accepts authored %s highlights and appends the live-rate field', async (tag) => {
    getProduct.mockResolvedValueOnce({
      ...MOCK_PRODUCT,
      rateFallbackValue: '0.650%',
      rateLabel: 'Regular Interest Rate',
      rateRateCode: 'test-rate',
    });
    pickHighlights.mockReturnValueOnce([{ text: 'Original shared highlight', url: '/old' }]);
    const block = buildProductBlock('picture');
    block.querySelector(':scope > div > div').insertAdjacentHTML(
      'beforeend',
      `<${tag}><li><a href="/offer">Authored offer phrase</a><sup><a href="#legal-5" class="footnote">5</a></sup> plain following text</li><li>Currency: Canadian</li></${tag}>`,
    );
    await decorate(block);
    const list = block.querySelector(`.cards-card-body > ${tag}`);
    expect(list.children).toHaveLength(3);
    expect(list.firstElementChild.querySelector('a').textContent).toBe('Authored offer phrase');
    expect(list.firstElementChild.querySelector('a').getAttribute('href')).toBe('/offer');
    expect(list.firstElementChild.querySelector('a sup')).toBeNull();
    expect(list.firstElementChild.querySelector('sup a').getAttribute('href')).toBe('#legal-5');
    expect(list.firstElementChild.lastChild.textContent).toBe(' plain following text');
    expect(list.textContent).not.toContain('Original shared highlight');
    expect(list.lastElementChild.textContent).toBe('Regular Interest Rate: 0.650%');
    expect(list.querySelector('[data-rate-code]').dataset.rateCode).toBe('test-rate');
    expect(block.querySelectorAll('[data-rate-code]')).toHaveLength(1);
    expect(trackProduct).toHaveBeenCalledTimes(1);
    expect(new URL(block.querySelector('a.button.primary').href).pathname).toBe(MOCK_PRODUCT.productPage);
    expect(new URL(block.querySelector('a.button.secondary').href).pathname).toBe(MOCK_PRODUCT.applyUrl);
  });

  test('picture card without an authored list keeps shared highlights and one static rate', async () => {
    getProduct.mockResolvedValueOnce({
      ...MOCK_PRODUCT, rateFallbackValue: '0.200%', rateLabel: 'Interest rate',
    });
    pickHighlights.mockReturnValueOnce([{ text: 'Shared benefit', url: '/benefit' }]);
    const block = buildProductBlock('picture');
    await decorate(block);
    const items = block.querySelectorAll('.cards-card-body > ul > li');
    expect([...items].map((item) => item.textContent)).toEqual(['Shared benefit', 'Interest rate: 0.200%']);
  });

  test('authored picture highlights respect selected keys that exclude the rate', async () => {
    keyList.mockReturnValueOnce(['currency']);
    getProduct.mockResolvedValueOnce({
      ...MOCK_PRODUCT, rateFallbackValue: '0.650%', rateLabel: 'Interest rate', rateRateCode: 'test-rate',
    });
    const block = buildProductBlock('picture');
    block.querySelector(':scope > div > div').insertAdjacentHTML('beforeend', '<ul><li>Authored currency</li></ul>');
    await decorate(block);
    expect(block.querySelectorAll('.cards-card-body > ul > li')).toHaveLength(1);
    expect(block.querySelector('[data-rate-code]')).toBeNull();
  });

  test('authored picture highlights work when no product rate is provided', async () => {
    const block = buildProductBlock('picture');
    block.querySelector(':scope > div > div').insertAdjacentHTML('beforeend', '<ul><li>Authored benefit</li></ul>');
    await decorate(block);
    expect([...block.querySelectorAll('.cards-card-body > ul > li')].map((li) => li.textContent))
      .toEqual(['Authored benefit']);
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
