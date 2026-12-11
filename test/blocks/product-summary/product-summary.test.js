import decorate from '../../../blocks/product-summary/product-summary.js';
import {
  getProduct, isCreditCard, isPrice, monthlyFees, offerCells, pickHighlights, cardStats,
} from '../../../utils/products.js';
import { footnoteSup, resolveRefLinks } from '../../../utils/footnotes.js';
import { trackProduct } from '../../../scripts/ecommerce-analytics.js';

jest.mock('../../../utils/products.js', () => ({
  getProduct: jest.fn(),
  isCreditCard: jest.fn(),
  monthlyFees: jest.fn(),
  offerCells: jest.fn(),
  pickHighlights: jest.fn(),
  cardStats: jest.fn(),
  calculatorLink: jest.fn(() => null),
  isPrice: jest.fn(() => false),
  modalUrl: jest.fn(() => ''),
}));

jest.mock('../../../utils/footnotes.js', () => ({
  expandRefs: jest.fn((text) => text || ''),
  footnoteSup: jest.fn().mockReturnValue(''),
  resolveRefLinks: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../../scripts/scripts.js', () => ({
  decorateIcons: jest.fn(),
  decorateMain: jest.fn(),
  decorateExternalLinks: jest.fn(),
}));

const ACCOUNT = {
  name: 'Test Chequing',
  category: 'chequing',
  categoryLabel: 'Chequing',
  tagline: 'Great savings',
  productPage: '/products/test-chequing',
  applyUrl: 'https://apply.rbc.com/chequing',
  cardImage: null,
  cardImageAlt: '',
  fees: [{
    label: 'Monthly fee', displayValue: '$0', amount: 0, footnotes: '',
  }],
  highlights: [],
  note: '',
  slug: 'test-chequing',
};

const CARD = {
  name: 'Test Visa',
  category: 'credit-card',
  categoryLabel: 'Credit Cards',
  tagline: 'Earn rewards',
  productPage: '/products/test-visa',
  applyUrl: 'https://apply.rbc.com/visa',
  cardImage: '/images/visa.png',
  cardImageAlt: 'Visa Card',
  fees: [{
    label: 'Annual fee', displayValue: '$39', amount: 39, footnotes: '',
  }],
  highlights: [{ text: 'Earn points', icon: 'star', default: 'true' }],
  note: 'Some important note',
  offerHeadline: '',
  slug: 'test-visa',
};

function makeBlock(href = '/products/test-chequing', extraRows = []) {
  const block = document.createElement('div');
  const firstRow = document.createElement('div');
  const firstCell = document.createElement('div');
  const a = document.createElement('a');
  a.href = href;
  a.textContent = href.split('/').pop();
  firstCell.append(a);
  firstRow.append(firstCell);
  block.append(firstRow, ...extraRows);
  return block;
}

function makeFeatureRow(text = 'Feature text') {
  const row = document.createElement('div');
  const cell = document.createElement('div');
  cell.innerHTML = `<p>${text}</p>`;
  row.append(cell);
  return row;
}

function makePictureRow() {
  const row = document.createElement('div');
  const cell = document.createElement('div');
  const img = document.createElement('img');
  img.src = '/images/bg.jpg';
  cell.append(img);
  row.append(cell);
  return row;
}

beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, json: jest.fn() });
  getProduct.mockResolvedValue(undefined);
  isCreditCard.mockReturnValue(false);
  isPrice.mockReturnValue(false);
  footnoteSup.mockReturnValue('');
  monthlyFees.mockReturnValue({
    regular: '$0', rebate: '', regularFootnotes: '', rebateFootnotes: '',
  });
  offerCells.mockReturnValue(null);
  pickHighlights.mockReturnValue([]);
  cardStats.mockReturnValue(null);
  document.body.innerHTML = '';
});

afterEach(() => {
  delete global.fetch;
  jest.clearAllMocks();
  document.body.innerHTML = '';
});

describe('product-summary decorate', () => {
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

  test('returns early when first row has no product link', async () => {
    const block = document.createElement('div');
    const row = document.createElement('div');
    const cell = document.createElement('div');
    cell.textContent = 'No link here';
    row.append(cell);
    block.append(row);
    await decorate(block);
    expect(getProduct).not.toHaveBeenCalled();
    expect(block.children.length).toBe(1);
  });

  test('returns early when getProduct returns null', async () => {
    getProduct.mockResolvedValue(null);
    const block = makeBlock();
    const originalChildren = block.children.length;
    await decorate(block);
    expect(block.children.length).toBe(originalChildren);
  });

  test('renders account summary for non-credit-card product', async () => {
    getProduct.mockResolvedValue({ ...ACCOUNT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    expect(block.querySelector('h2')).not.toBeNull();
    expect(block.querySelector('h2').textContent).toBe('Test Chequing');
    expect(block.querySelector('.product-summary-head')).not.toBeNull();
    expect(block.querySelector('.product-summary-price')).not.toBeNull();
  });

  test.each([
    ['simple', []],
    ['with artwork', [makePictureRow()]],
  ])('places account fee footnotes before the period in %s summaries', async (_, rows) => {
    getProduct.mockResolvedValue({ ...ACCOUNT });
    isPrice.mockReturnValue(true);
    monthlyFees.mockReturnValue({
      regular: '$0', rebate: '', regularFootnotes: 'fee-a,fee-b', rebateFootnotes: '',
    });
    footnoteSup.mockReturnValue('<sup><a data-ref="fee-a">3</a>,<a data-ref="fee-b">4</a></sup>');
    const block = makeBlock('/products/test-chequing', rows);
    document.body.append(block);

    await decorate(block);

    const price = block.querySelector('.product-summary-price > p');
    expect(price.innerHTML).toBe('<strong>$0</strong><sup><a data-ref="fee-a">3</a>,<a data-ref="fee-b">4</a></sup>/mo');
    expect(footnoteSup).toHaveBeenCalledWith('fee-a,fee-b', ACCOUNT.productPage);
  });

  test('keeps a nonnumeric fee without a period and retains its footnote', async () => {
    getProduct.mockResolvedValue({ ...ACCOUNT });
    monthlyFees.mockReturnValue({
      regular: 'Free', rebate: '', regularFootnotes: 'fee-a', rebateFootnotes: '',
    });
    footnoteSup.mockReturnValue('<sup><a data-ref="fee-a">3</a></sup>');
    const block = makeBlock();
    document.body.append(block);

    await decorate(block);

    expect(block.querySelector('.product-summary-price > p').innerHTML)
      .toBe('<strong>Free</strong><sup><a data-ref="fee-a">3</a></sup>');
  });

  test('account summary includes apply button', async () => {
    getProduct.mockResolvedValue({ ...ACCOUNT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    const btn = block.querySelector('a.button');
    expect(btn).not.toBeNull();
  });

  test('account summary shows rebate line when rebate is returned', async () => {
    monthlyFees.mockReturnValue({
      regular: '$4', rebate: '$0', regularFootnotes: '', rebateFootnotes: '',
    });
    getProduct.mockResolvedValue({ ...ACCOUNT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    expect(block.querySelector('.product-summary-rebate')).not.toBeNull();
  });

  test('account summary uses feature rows for list', async () => {
    getProduct.mockResolvedValue({ ...ACCOUNT });
    const block = makeBlock('/products/test-chequing', [makeFeatureRow('No fees')]);
    document.body.append(block);
    await decorate(block);
    const ul = block.querySelector('.product-summary-features');
    expect(ul).not.toBeNull();
    expect(ul.querySelectorAll('li').length).toBe(1);
  });

  test('adds credit-card class for credit card product', async () => {
    getProduct.mockResolvedValue({ ...CARD });
    isCreditCard.mockReturnValue(true);
    const block = makeBlock('/products/test-visa');
    document.body.append(block);
    await decorate(block);
    expect(block.classList.contains('credit-card')).toBe(true);
  });

  test('renders card summary for credit card product', async () => {
    getProduct.mockResolvedValue({ ...CARD });
    isCreditCard.mockReturnValue(true);
    monthlyFees.mockReturnValue({
      regular: '$39', rebate: '', regularFootnotes: '', rebateFootnotes: '',
    });
    const block = makeBlock('/products/test-visa');
    document.body.append(block);
    await decorate(block);
    expect(block.querySelector('.product-summary-body')).not.toBeNull();
    expect(block.querySelector('.product-summary-art')).not.toBeNull();
  });

  test('card summary renders note when product.note is set', async () => {
    getProduct.mockResolvedValue({ ...CARD });
    isCreditCard.mockReturnValue(true);
    const block = makeBlock('/products/test-visa');
    document.body.append(block);
    await decorate(block);
    expect(block.querySelector('.product-summary-note')).not.toBeNull();
  });

  test('card summary renders fee row when fees exist', async () => {
    getProduct.mockResolvedValue({ ...CARD });
    isCreditCard.mockReturnValue(true);
    const block = makeBlock('/products/test-visa');
    document.body.append(block);
    await decorate(block);
    expect(block.querySelector('.product-summary-fee')).not.toBeNull();
  });

  test('card summary uses pickHighlights when no feature rows', async () => {
    pickHighlights.mockReturnValue([{ text: 'Earn 1% cash back', icon: '', url: '' }]);
    getProduct.mockResolvedValue({ ...CARD });
    isCreditCard.mockReturnValue(true);
    const block = makeBlock('/products/test-visa');
    document.body.append(block);
    await decorate(block);
    expect(pickHighlights).toHaveBeenCalled();
    const ul = block.querySelector('.product-summary-features');
    expect(ul).not.toBeNull();
  });

  test('card summary uses featureList when feature rows present', async () => {
    getProduct.mockResolvedValue({ ...CARD });
    isCreditCard.mockReturnValue(true);
    const block = makeBlock('/products/test-visa', [makeFeatureRow('Travel insurance')]);
    document.body.append(block);
    await decorate(block);
    // When features exist, pickHighlights is NOT called for the feature list
    const ul = block.querySelector('.product-summary-features');
    expect(ul).not.toBeNull();
  });

  test('card summary renders offer box when offerCells returns cells', async () => {
    offerCells.mockReturnValue(['<p class="offer-label">Offer</p>', '<p>Earn double points this month.</p>']);
    getProduct.mockResolvedValue({ ...CARD });
    isCreditCard.mockReturnValue(true);
    const block = makeBlock('/products/test-visa');
    document.body.append(block);
    await decorate(block);
    expect(block.querySelector('.product-summary-offer')).not.toBeNull();
  });

  test('background image extracted from picture-only row', async () => {
    getProduct.mockResolvedValue({ ...CARD });
    isCreditCard.mockReturnValue(true);
    const bgRow = makePictureRow();
    const block = makeBlock('/products/test-visa', [bgRow]);
    document.body.append(block);
    await decorate(block);
    expect(block.querySelector('.product-summary-background')).not.toBeNull();
  });

  test('external productPage gets target and rel on the see-all link', async () => {
    getProduct.mockResolvedValue({ ...CARD, productPage: 'https://external.site/visa' });
    isCreditCard.mockReturnValue(true);
    const block = makeBlock('/products/test-visa');
    document.body.append(block);
    await decorate(block);
    const moreLink = block.querySelector('.product-summary-more a');
    expect(moreLink).not.toBeNull();
    expect(moreLink.target).toBe('_blank');
    expect(moreLink.rel).toBe('noopener');
  });

  test('resolveRefLinks is called after rendering', async () => {
    getProduct.mockResolvedValue({ ...ACCOUNT });
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    expect(resolveRefLinks).toHaveBeenCalledWith(block);
  });

  test('trackProduct is called with the product', async () => {
    const product = { ...ACCOUNT };
    getProduct.mockResolvedValue(product);
    const block = makeBlock();
    document.body.append(block);
    await decorate(block);
    expect(trackProduct).toHaveBeenCalledWith(block, product, expect.any(Object));
  });

  test('rich account: a heading and line beside the link and text under the art override the record', async () => {
    getProduct.mockResolvedValue(ACCOUNT);
    const art = makePictureRow();
    art.firstElementChild.insertAdjacentHTML('beforeend', '<p>Compte</p>');
    const block = makeBlock('/products/test-chequing', [art]);
    block.firstElementChild.firstElementChild.insertAdjacentHTML('beforeend', '<h2>Page Name</h2><p>Page tagline</p>');
    await decorate(block);
    expect(block.querySelector('h2').textContent).toBe('Page Name');
    expect(block.querySelector('.product-summary-head strong').textContent).toBe('Page tagline');
    expect(block.querySelector('.product-summary-label').textContent).toBe('Compte');
    expect(block.querySelectorAll('.product-summary-features li')).toHaveLength(0);
  });

  test('more: features after the third fold behind a toggle', async () => {
    getProduct.mockResolvedValue(ACCOUNT);
    const block = makeBlock('/products/test-chequing', [makePictureRow(), ...[1, 2, 3, 4, 5].map((n) => makeFeatureRow(`F${n}`))]);
    block.classList.add('more');
    await decorate(block);
    const lists = block.querySelectorAll('.product-summary-features');
    expect(lists[0].children).toHaveLength(3);
    expect(block.querySelector('details.product-summary-more-benefits summary').textContent).toBe('View More Top Benefits');
    expect(lists[1].textContent).toBe('F4F5');
  });

  test('rich account: an authored CTA link keeps its own URL', async () => {
    getProduct.mockResolvedValue(ACCOUNT);
    const cta = document.createElement('div');
    cta.innerHTML = '<div><strong><a href="https://apply.test/student">Open Account Online</a></strong></div>';
    const block = makeBlock('/products/test-chequing', [makePictureRow(), cta]);
    await decorate(block);
    const button = block.querySelector('a.button');
    expect(button.textContent).toBe('Open Account Online');
    expect(button.getAttribute('href')).toBe('https://apply.test/student');
  });
});
