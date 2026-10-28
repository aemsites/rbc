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
