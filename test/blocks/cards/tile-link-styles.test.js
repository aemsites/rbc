import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '../../../blocks/cards/cards.css'), 'utf8');
const rule = css.match(/(\.cards \.tile-content [^{]+)\{\s*font-weight:\s*400;\s*text-decoration:\s*underline;\s*\}/);

test.each([
  ['<p>Load available <a href="/offers">offers</a> to your card.</p>', true],
  ['<p class="link-wrapper"><a href="/more">View More Details</a></p>', false],
  ['<p class="button-wrapper"><a href="/apply" class="button">Apply</a></p>', false],
  ['<p class="tile-title h3">Offer<sup><a href="#legal-1">†</a></sup></p>', false],
  ['<p>Brands.<sup><a href="#legal-16" class="footnote">16</a></sup></p>', false],
])('underlines only inline links in tile copy: %s', (html, underlined) => {
  expect(rule).not.toBeNull();
  document.body.innerHTML = `<div class="cards tile"><ul><li><div class="tile-content">${html}</div></li></ul></div>`;
  expect(document.querySelectorAll(rule[1].trim()).length > 0).toBe(underlined);
});
