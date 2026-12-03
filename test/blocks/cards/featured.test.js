// featured.js (worktree) imports decorateIcons from scripts/scripts.js — mock it so the
// AEM page-initialisation side-effects never run during tests.
import featuredBody, { featuredArt } from '../../../blocks/cards/featured.js';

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

describe('featuredBody offer pill', () => {
  const offerProduct = {
    ...product,
    offerBadge: '+ Get up to $600',
    offerHeadline: 'Open an eligible account and get up to $600',
    offerEyebrow: 'Special Offer',
  };

  test('shows the offer badge as a pill above the name instead of the offer box', () => {
    const body = featuredBody(offerProduct, {}, [], { pill: true });
    const pill = body.querySelector('.cards-featured-pill');
    expect(pill.textContent).toBe('Get up to $600');
    expect(pill.nextElementSibling.querySelector('h3')).not.toBeNull();
    expect(body.querySelector('.cards-featured-offer')).toBeNull();
  });

  test('keeps the offer box without the offer style', () => {
    const body = featuredBody(offerProduct, {}, []);
    expect(body.querySelector('.cards-featured-pill')).toBeNull();
    expect(body.querySelector('.cards-featured-offer')).not.toBeNull();
  });

  test('shows no pill when the card hides its offer', () => {
    const body = featuredBody(offerProduct, {}, [], { pill: true, offer: false });
    expect(body.querySelector('.cards-featured-pill')).toBeNull();
  });
});
