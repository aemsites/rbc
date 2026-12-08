// featured.js (worktree) imports decorateIcons from scripts/scripts.js — mock it so the
// AEM page-initialisation side-effects never run during tests.
import featuredBody, { featuredArt, decorateAuthoredOffer } from '../../../blocks/cards/featured.js';

jest.mock('../../../scripts/scripts.js', () => ({ decorateIcons: jest.fn() }));

const product = {
  name: 'Test Card',
  tagline: 'tagline',
  productPage: '/products/test',
  cardImage: null,
  cardImageAlt: '',
  fees: [],
  applyUrl: null,
  category: 'credit-card',
  highlights: [],
};

describe('featuredArt', () => {
  test('returns null when product.cardImage is falsy and no picture arg', () => {
    expect(featuredArt(product, null, null)).toBeNull();
  });

  test('returns cards-featured-art wrapper containing the picture', () => {
    const picture = document.createElement('picture');
    const result = featuredArt(product, null, picture);
    expect(result).not.toBeNull();
    expect(result.classList.contains('cards-featured-art')).toBe(true);
    expect(result.contains(picture)).toBe(true);
  });

  test('includes cards-featured-label when label string is provided', () => {
    const picture = document.createElement('picture');
    const result = featuredArt(product, 'Credit Card', picture);
    const label = result.querySelector('.cards-featured-label');
    expect(label).not.toBeNull();
    expect(label.textContent).toBe('Credit Card');
  });

  test('omits cards-featured-label when label is falsy', () => {
    const picture = document.createElement('picture');
    const result = featuredArt(product, '', picture);
    expect(result.querySelector('.cards-featured-label')).toBeNull();
  });
});

describe('featuredBody', () => {
  test('renders h3 with product name', () => {
    const body = featuredBody(product, {}, []);
    expect(body.querySelector('h3').textContent).toBe('Test Card');
  });

  test('renders a link with productPage href', () => {
    const body = featuredBody(product, {}, []);
    expect(body.querySelector('a[href*="/products/test"]')).not.toBeNull();
  });
});

describe('featuredBody offer cards', () => {
  const account = {
    ...product,
    category: 'chequing',
    offerBadge: '+ Get up to $600',
    fees: [
      { label: 'Monthly fee', displayValue: '$16.95', amount: 16.95 },
      { label: 'Monthly fee with Value Program Rebate', displayValue: '$4', amount: 4 },
    ],
  };
  const link = (href, text) => Object.assign(document.createElement('a'), { href, textContent: text });

  test('shows the offer badge as a pill without its "+" and no offer box', () => {
    const body = featuredBody(account, {}, [], { pill: true });
    expect(body.querySelector('.cards-featured-pill').textContent).toBe('Get up to $600');
    expect(body.querySelector('.cards-featured-offer')).toBeNull();
  });

  test('writes the fee per month with the Value Program price', () => {
    const body = featuredBody(account, {}, [], { pill: true });
    expect(body.querySelector('.cards-featured-price').textContent).toBe('$16.95/moor $4/mo with the Value Program');
  });

  test('an authored benefits link and note replace the defaults, in order', () => {
    const note = document.createElement('p');
    note.textContent = 'Not sure?';
    const body = featuredBody(account, {}, [], {
      pill: true, more: link('/ca/en/modals/sig-features', 'View More Account Benefits'), notes: [note],
    });
    const benefits = body.querySelector('.link-wrapper a');
    expect(benefits.getAttribute('href')).toMatch(/\/ca\/en\/modals\/sig-features$/);
    expect(benefits.textContent).toBe('View More Account Benefits');
    expect(body.querySelector('.link-wrapper').nextElementSibling).toBe(note);
  });
});

describe('decorateAuthoredOffer', () => {
  const card = (body) => {
    const li = document.createElement('li');
    li.innerHTML = `<div class="cards-card-image"></div><div class="cards-card-body">${body}</div>`;
    return li;
  };

  test('two or more bold-label lines in a row become the card figures', () => {
    const li = card('<p><strong>Annual Fee</strong> <del>$120</del> $85</p><p><strong>Purchase Rate</strong> 21.99%</p>');
    decorateAuthoredOffer(li);
    const figures = [...li.querySelectorAll('.cards-featured-stats > div')];
    expect(figures.map((f) => f.querySelector('dt').textContent)).toEqual(['Annual Fee', 'Purchase Rate']);
    expect(figures[0].classList.contains('cards-featured-stat-wide')).toBe(true);
  });

  test('a single bold-led line stays a line', () => {
    const li = card('<p><strong>$0</strong> /month</p><p>Plain copy</p>');
    decorateAuthoredOffer(li);
    expect(li.querySelector('.cards-featured-stats')).toBeNull();
  });
});
