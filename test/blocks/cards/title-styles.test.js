import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '../../../blocks/cards/cards.css'), 'utf8');

describe('semantic card title styles', () => {
  test('list titles retain paragraph spacing without increasing specificity', () => {
    expect(css).toMatch(/\.cards\.list \.cards-card-body :where\(p, \.cards-card-title\)\s*\{\s*margin: var\(--space-3xs\) 0 0;/);
  });

  test('product titles retain paragraph weight while title margins take precedence', () => {
    expect(css).toMatch(/\.cards\.product \.cards-product-head :where\(p, \.cards-card-title\)\s*\{\s*margin: var\(--space-2xs\) 0 0;\s*font-style: italic;\s*font-weight: 400;/);
    expect(css).toMatch(/\.cards\.product \.cards-product-head \.cards-card-title\s*\{\s*margin: 0;/);
  });
});
