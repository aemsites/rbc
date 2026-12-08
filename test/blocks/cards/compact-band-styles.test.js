import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const styles = readFileSync(resolve(__dirname, '../../../styles/styles.css'), 'utf8');
const [, sectionRule] = styles.match(/(main > \.section\[data-layout\]:has\(> \.cards-wrapper > \.cards\.compact\.icons\))\s*\{\s*grid-template-columns/);

test.each([
  ['<div class="cards icons horizontal compact"></div>', true],
  ['<div class="cards icons horizontal"></div>', false],
  ['<div class="cards product compact"></div>', false],
])('label + compact band sections hug their content: %s', (block, matches) => {
  document.body.innerHTML = `<main><div class="section" data-layout="33-66"><div class="default-content-wrapper"><p>Award winning banking:</p></div><div class="cards-wrapper">${block}</div></div></main>`;
  expect(document.querySelectorAll(sectionRule).length > 0).toBe(matches);
});
