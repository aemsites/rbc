import {
  isPrice, keyList, pickHighlights, monthlyFees, isCreditCard, offerLegalPage,
  fetchProducts, getProduct, getProducts, zeroPrice, offerCells, cardStats, priceFootnotes,
  modalUrl, calculatorLink,
} from '../../utils/products.js';

describe('modalUrl', () => {
  test.each([
    '/ca/en/modals/adv',
    '/ca/fr/modals/vip',
    '/ca/zh-hans/modals/sig',
    '/modals/d2d',
  ])('accepts %s', (path) => expect(modalUrl(` ${path} `)).toBe(path));

  test.each([
    '/ca/en/fragments/adv',
    '/ca/en/personal/modals/adv',
    'https://example.com/modals/adv',
    '/ca/en/modals/adv?x=1',
    '/ca/en/modals/',
    '',
    undefined,
  ])('rejects %s', (path) => expect(modalUrl(path)).toBe(''));
});

describe('calculatorLink', () => {
  test('links a market-folder calculator modal', () => {
    const a = calculatorLink({ calculatorUrl: '/ca/en/modals/adv' }, 'with the Value Program');
    expect(a.getAttribute('href')).toBe('/ca/en/modals/adv');
    expect(a.getAttribute('aria-haspopup')).toBe('dialog');
    expect(a.textContent).toBe('with the Value Program');
  });
});

describe('priceFootnotes', () => {
  const fee = { footnotes: 'monthly-fee-charged, low-cost-commitment' };
  const product = { productPage: '/bank-accounts/chequing-accounts/day-to-day-banking' };
  afterEach(() => window.history.pushState({}, '', '/'));

  test('cites the fee notes on the product\'s own page', () => {
    window.history.pushState({}, '', '/bank-accounts/chequing-accounts/day-to-day-banking');
    expect(priceFootnotes(fee, product)).toBe('monthly-fee-charged, low-cost-commitment');
  });
  test('cites nothing on another product\'s page, as live\'s cross-sell cards do', () => {
    window.history.pushState({}, '', '/bank-accounts/chequing-accounts/vip-banking');
    expect(priceFootnotes(fee, product)).toBe('');
  });
});

describe('isPrice', () => {
  test('matches prefix dollar-amount format', () => expect(isPrice('$4.99')).toBe(true));
  test('matches spaced prefix format', () => expect(isPrice('$ 10')).toBe(true));
  test('matches suffix dollar-amount format', () => expect(isPrice('4 $')).toBe(true));
  test('matches $0', () => expect(isPrice('$0')).toBe(true));
  test.each(['HK$0', 'US$3', '€0', '£0', '0,00 HKD', '0,00 €', '0,00 £', '3,00 $ US'])(
    'matches foreign currency amount %s',
    (value) => expect(isPrice(value)).toBe(true),
  );
  test.each(['As low as $4', '6 debits', '1 RBC account'])(
    'rejects %s',
    (value) => expect(isPrice(value)).toBe(false),
  );
  test('rejects plain text', () => expect(isPrice('Free')).toBe(false));
  test('rejects empty string', () => expect(isPrice('')).toBe(false));
  test('returns false with no argument', () => expect(isPrice()).toBe(false));
});

describe('keyList', () => {
  const cell = (text) => ({ textContent: text });
  test('splits comma-separated string', () => expect(keyList(cell('a, b, c'))).toEqual(['a', 'b', 'c']));
  test('trims whitespace', () => expect(keyList(cell('  x , y  '))).toEqual(['x', 'y']));
  test('filters empty entries', () => expect(keyList(cell('a,,b'))).toEqual(['a', 'b']));
  test('returns empty array for null', () => expect(keyList(null)).toEqual([]));
  test('returns empty array for empty textContent', () => expect(keyList(cell(''))).toEqual([]));
});

describe('pickHighlights', () => {
  const highlights = [
    { key: 'a', text: 'Alpha', default: 'true' },
    { key: 'b', text: 'Beta', default: 'false' },
    { key: 'c', text: 'Gamma', default: 'true' },
  ];
  const product = { highlights };

  test('picks in key order when keys provided', () => {
    expect(pickHighlights(product, ['b', 'a'])).toEqual([highlights[1], highlights[0]]);
  });
  test('omits keys that do not match', () => {
    expect(pickHighlights(product, ['a', 'missing'])).toEqual([highlights[0]]);
  });
  test('returns defaults when no keys given', () => {
    expect(pickHighlights(product)).toEqual([highlights[0], highlights[2]]);
  });
  test('returns all when no defaults and no keys', () => {
    const p = { highlights: [{ key: 'a' }, { key: 'b' }] };
    expect(pickHighlights(p)).toEqual(p.highlights);
  });
  test('returns empty array when key list has no matches', () => {
    expect(pickHighlights(product, ['nonexistent'])).toEqual([]);
  });
});

describe('monthlyFees', () => {
  test('returns first fee as regular', () => {
    const product = { fees: [{ displayValue: '$10.95', label: 'Monthly', footnotes: '' }] };
    expect(monthlyFees(product).regular).toBe('$10.95');
  });
  test('returns empty regular when no fees', () => {
    expect(monthlyFees({ fees: [] }).regular).toBe('');
  });
  test('extracts Value Program fee as rebate', () => {
    const product = {
      fees: [
        { displayValue: '$10.95', label: 'Monthly', footnotes: '' },
        { displayValue: '$4.00', label: 'Value Program', footnotes: '' },
      ],
    };
    expect(monthlyFees(product).rebate).toBe('$4.00');
  });
  test('strips as low as prefix', () => {
    const product = {
      fees: [
        { displayValue: '$10.95', label: 'Monthly', footnotes: '' },
        { displayValue: 'as low as $4.00', label: 'Value Program', footnotes: '' },
      ],
    };
    expect(monthlyFees(product).rebate).toBe('$4.00');
  });
  test('strips French aussi peu que prefix', () => {
    const product = {
      fees: [
        { displayValue: '$10.95', label: 'Mensuel', footnotes: '' },
        { displayValue: 'aussi peu que $4.00', label: 'Programme Valeur', footnotes: '' },
      ],
    };
    expect(monthlyFees(product).rebate).toBe('$4.00');
  });
  test('returns empty rebate when no Value Program fee', () => {
    const product = { fees: [{ displayValue: '$10.95', label: 'Monthly', footnotes: '' }] };
    expect(monthlyFees(product).rebate).toBe('');
  });
  test('returns footnotes for regular and rebate fees', () => {
    const product = {
      fees: [
        { displayValue: '$10.95', label: 'Monthly', footnotes: 'note-1' },
        { displayValue: '$4.00', label: 'Value Program', footnotes: 'note-2' },
      ],
    };
    const result = monthlyFees(product);
    expect(result.regularFootnotes).toBe('note-1');
    expect(result.rebateFootnotes).toBe('note-2');
  });
});

describe('isCreditCard', () => {
  test('returns true for credit-card', () => expect(isCreditCard({ category: 'credit-card' })).toBe(true));
  test('returns false for chequing', () => expect(isCreditCard({ category: 'chequing' })).toBe(false));
  test('returns false for savings', () => expect(isCreditCard({ category: 'savings' })).toBe(false));
});

describe('offerLegalPage', () => {
  test('returns offerDetailsUrl when site-relative', () => {
    const product = { offerDetailsUrl: '/offers/summer', productPage: '/products/visa' };
    expect(offerLegalPage(product)).toBe('/offers/summer');
  });
  test('returns productPage when offerDetailsUrl is external', () => {
    const product = { offerDetailsUrl: 'https://external.com/offer', productPage: '/products/visa' };
    expect(offerLegalPage(product)).toBe('/products/visa');
  });
  test('returns productPage when offerDetailsUrl is undefined', () => {
    expect(offerLegalPage({ productPage: '/products/visa' })).toBe('/products/visa');
  });
});

describe('fetchProducts / getProduct / getProducts', () => {
  const mockData = [
    {
      path: '/ca/en/products/visa-gold', sortOrder: '2', highlights: [], fees: [], category: 'credit-card', persona: 'rewards', productCode: 'VG001', offerHeadline: 'Old deal', offerBadge: 'Old', offerEndDate: '2026-10-27',
    },
    {
      path: '/ca/en/products/smart-savings',
      sortOrder: '1',
      highlights: [
        '<div><div><h3>text</h3></div><div>Earn interest[[offer]] today</div></div><div><div><h3>linkText</h3></div><div>Earn interest</div></div><div><div><h3>url</h3></div><div>/offer</div></div>',
      ],
      fees: [
        '<div><div><h3>label</h3></div><div>Seniors[[seniors-rebate]] Rebate</div></div><div><div><h3>footnotes</h3></div><div>other-note, seniors-rebate</div></div><div><div><h3>amount</h3></div><div>8.95</div></div>',
        '<div><div><h3>label</h3></div><div>Monthly fee</div></div>',
        '<div><div><h3>label</h3></div><div>Aînés[[seniors-rebate]]</div></div>',
      ],
      category: 'savings',
      persona: 'general',
      productCode: 'SS001',
      offerHeadline: 'Deal',
      offerStartDate: '2026-10-28',
      offerEndDate: '2026-10-28',
    },
    {
      path: '/ca/en/products/visa-avion', sortOrder: '3', highlights: [], fees: [], offerHeadline: 'Soon', offerStartDate: '2026-10-29',
    },
  ];

  beforeAll(() => {
    // 11:30 pm Oct 28 in Toronto, already Oct 29 in UTC
    jest.useFakeTimers({ now: new Date('2026-10-29T03:30:00Z') });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: mockData }),
    });
  });

  afterAll(() => {
    jest.useRealTimers();
    global.fetch = undefined;
  });

  test('fetchProducts drops offers whose end date has passed in Toronto', async () => {
    const [current, expired] = await fetchProducts();
    expect(current.offerHeadline).toBe('Deal');
    expect(expired).not.toHaveProperty('offerHeadline');
    expect(expired).not.toHaveProperty('offerBadge');
    expect(expired).not.toHaveProperty('offerEndDate');
  });

  test('fetchProducts drops offers whose start date is still ahead in Toronto', async () => {
    const [current, , pending] = await fetchProducts();
    expect(current.offerStartDate).toBe('2026-10-28');
    expect(pending.path).toBe('/ca/en/products/visa-avion');
    expect(pending).not.toHaveProperty('offerHeadline');
    expect(pending).not.toHaveProperty('offerStartDate');
  });

  test('fetchProducts returns array sorted by sortOrder', async () => {
    const products = await fetchProducts();
    expect(Array.isArray(products)).toBe(true);
    expect(products.length).toBe(3);
    expect(products[0].slug).toBe('smart-savings');
    expect(products[1].slug).toBe('visa-gold');
  });

  test('fetchProducts normalizes path to slug', async () => {
    const products = await fetchProducts();
    expect(products[0].slug).toBe('smart-savings');
  });

  test('preserves the authored highlight link text from the index', async () => {
    const [product] = await fetchProducts();
    expect(product.highlights[0]).toEqual({
      text: 'Earn interest[[offer]] today', linkText: 'Earn interest', url: '/offer',
    });
  });

  test('preserves rail label references while providing plain labels and notes to other displays', async () => {
    const [product] = await fetchProducts();
    expect(product.fees[0]).toMatchObject({
      railLabel: 'Seniors[[seniors-rebate]] Rebate',
      label: 'Seniors Rebate',
      footnotes: 'other-note,seniors-rebate',
      amount: 8.95,
    });
    expect(product.fees[1].label).toBe('Monthly fee');
    expect(product.fees[1]).not.toHaveProperty('railLabel');
    expect(product.fees[2]).toMatchObject({
      railLabel: 'Aînés[[seniors-rebate]]',
      label: 'Aînés',
      footnotes: 'seniors-rebate',
    });
  });

  test('fetchProducts converts sortOrder to number', async () => {
    const products = await fetchProducts();
    expect(typeof products[0].sortOrder).toBe('number');
  });

  test('getProduct finds by slug', async () => {
    const p = await getProduct('visa-gold');
    expect(p).toBeDefined();
    expect(p.slug).toBe('visa-gold');
  });

  test('getProduct finds by productCode', async () => {
    const p = await getProduct('SS001');
    expect(p).toBeDefined();
    expect(p.productCode).toBe('SS001');
  });

  test('getProduct returns undefined for unknown ref', async () => {
    expect(await getProduct('nonexistent-xyz')).toBeUndefined();
  });

  test('getProducts returns all with no filter', async () => {
    const all = await getProducts();
    expect(all.length).toBe(3);
  });

  test('getProducts filters by category', async () => {
    const cards = await getProducts({ category: 'credit-card' });
    expect(cards.length).toBe(1);
    expect(cards[0].slug).toBe('visa-gold');
  });

  test('getProducts filters by persona', async () => {
    const rewards = await getProducts({ persona: 'rewards' });
    expect(rewards.length).toBe(1);
    expect(rewards[0].productCode).toBe('VG001');
  });

  test('getProducts returns empty when filter matches nothing', async () => {
    expect(await getProducts({ category: 'mortgage' })).toEqual([]);
  });
});

describe('zeroPrice', () => {
  test('returns formatted zero amount for current locale', () => {
    const result = zeroPrice();
    expect(result).toMatch(/\$0/);
  });
});

describe('offerCells', () => {
  test('returns null when product has no offerHeadline', () => {
    expect(offerCells({}, {})).toBeNull();
    expect(offerCells({ offerHeadline: '' }, {})).toBeNull();
  });

  test('returns array of two HTML strings', () => {
    const product = {
      offerHeadline: 'Get 500 points',
      offerEyebrow: 'Limited Offer',
      offerConditions: 'Terms apply',
      offerImage: null,
      offerEndDate: null,
      productPage: '/products/visa',
      offerDetailsUrl: '/offers/summer',
    };
    const result = offerCells(product, { offer: 'Offer', viewOfferDetails: 'View Details' });
    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBe(2);
    expect(result[0]).toContain('offer-label');
    expect(result[1]).toContain('Get 500 points');
  });

  test('includes offer end date when set', () => {
    const product = {
      offerHeadline: 'Summer Deal',
      offerEndDate: '2024-12-31',
      offerConditions: '',
      offerImage: null,
      productPage: '/products/visa',
      offerDetailsUrl: null,
    };
    const result = offerCells(product, { offerEnds: 'Offer ends' });
    expect(result[1]).toContain('Offer ends');
    expect(result[1]).toContain('2024');
  });

  test('uses default Offer label when eyebrow missing', () => {
    const product = {
      offerHeadline: 'Deal', offerConditions: '', offerImage: null, offerEndDate: null, productPage: '/products/visa', offerDetailsUrl: null,
    };
    expect(offerCells(product, {})[0]).toContain('Offer');
  });

  test('returns disclosure structure when disclose is true', () => {
    const product = {
      offerHeadline: 'Summer Deal',
      offerEyebrow: 'Offer',
      offerConditions: 'T&C',
      offerImage: null,
      offerEndDate: null,
      productPage: '/products/visa',
      offerDetailsUrl: '/offers/summer',
    };
    const ph = { offer: 'Offer', viewOfferDetails: 'View Offer Details', learnMore: 'Learn More' };
    const result = offerCells(product, ph, { disclose: true });
    expect(Array.isArray(result)).toBe(true);
    expect(result[1]).toContain('disclosure');
    expect(result[1]).toContain('Learn More');
  });

  test('omits learn-more when offerDetailsUrl matches current page', () => {
    const product = {
      offerHeadline: 'Deal',
      offerConditions: '',
      offerImage: null,
      offerEndDate: null,
      productPage: '/products/visa',
      offerDetailsUrl: '/',
    };
    const ph = { viewOfferDetails: 'View Offer Details', learnMore: 'Learn More' };
    const result = offerCells(product, ph, { disclose: true });
    expect(result[1]).not.toContain('Learn More');
  });

  test('renders offer conditions inline and links to the authored offer URL', () => {
    const product = {
      offerHeadline: 'Summer Deal',
      offerConditions: 'Conditions apply',
      productPage: '/bank-accounts/test',
      offerDetailsUrl: 'https://www.rbcroyalbank.com/investments/psi/hisa.html',
    };
    const ph = { learnMore: 'Learn More' };
    const cells = offerCells(product, ph, { inlineLearnMore: true });
    const body = document.createElement('div');
    [, body.innerHTML] = cells;
    expect(body.querySelector('details')).toBeNull();
    expect(body.textContent).toContain('Summer Deal');
    expect(body.textContent).toContain('Conditions apply');
    expect(body.querySelector('.link-wrapper a').textContent).toBe('Learn More');
    expect(body.querySelector('.link-wrapper a').href).toBe(product.offerDetailsUrl);
  });

  test('does not render an inline Learn More link without an authored URL', () => {
    const cells = offerCells({ offerHeadline: 'Deal' }, {}, { inlineLearnMore: true });
    const body = document.createElement('div');
    [, body.innerHTML] = cells;
    expect(body.querySelector('.link-wrapper')).toBeNull();
  });

  test('does not add a disclosure link without an offer details URL', () => {
    const cells = offerCells({ offerHeadline: 'Deal' }, {}, { disclose: true });
    const body = document.createElement('div');
    [, body.innerHTML] = cells;
    expect(body.querySelector('a')).toBeNull();
  });

  test('includes picture element when offerImage is set', () => {
    const product = {
      offerHeadline: 'Visual Deal',
      offerImage: '/images/offer.jpg',
      offerImageAlt: 'Offer',
      offerConditions: '',
      offerEndDate: null,
      productPage: '/products/visa',
      offerDetailsUrl: null,
    };
    const result = offerCells(product, {});
    expect(result[1]).toContain('<picture');
  });
});

describe('cardStats', () => {
  test('returns null for non-credit-card', () => {
    expect(cardStats({ category: 'savings', fees: [{}, {}] }, 'cls')).toBeNull();
  });

  test('returns null with fewer than 2 fees', () => {
    expect(cardStats({ category: 'credit-card', fees: [{}] }, 'cls')).toBeNull();
  });

  test('returns a dl element with rate rows', () => {
    const product = {
      category: 'credit-card',
      fees: [
        { label: 'Annual Fee', displayValue: '$120', footnotes: '' },
        { label: 'Purchase Rate', displayValue: '19.99%', footnotes: '' },
        { label: 'Cash Rate', displayValue: '22.99%', footnotes: '' },
      ],
      productPage: '/products/visa',
    };
    const dl = cardStats(product, 'card-stats');
    expect(dl.tagName).toBe('DL');
    expect(dl.className).toBe('card-stats');
    expect(dl.children.length).toBe(2);
  });

  test('dl rows have correct dt and dd content', () => {
    const product = {
      category: 'credit-card',
      fees: [
        { label: 'Annual Fee', displayValue: '$120', footnotes: '' },
        { label: 'Purchase Rate', displayValue: '19.99%', footnotes: '' },
      ],
      productPage: '/products/visa',
    };
    const dl = cardStats(product, 'stats');
    expect(dl.querySelector('dt').textContent).toBe('Purchase Rate');
    expect(dl.querySelector('dd').textContent).toContain('19.99%');
  });
});
