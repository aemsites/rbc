import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '../../../blocks/cards/cards.css'), 'utf8');
const rule = css.match(/(\.cards \.tile-content [^{]+)\{\s*font-weight:\s*400;\s*text-decoration:\s*underline;\s*\}/);
const carouselCss = readFileSync(resolve(__dirname, '../../../blocks/carousel/carousel.css'), 'utf8');
const carouselRule = carouselCss.match(/(\.carousel\.vantage \.tile-content p[^{]+)\{\s*text-decoration:\s*underline;\s*\}/);
const bottomTileRule = css.match(/(\.cards\.tile\.bottom \.tile-photo [^{]+)\{\s*text-decoration:\s*underline;\s*\}/);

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

test.each([
  ['<p>Load available <a href="/offers">offers</a> to your card.</p>', true],
  ['<p class="link-wrapper"><a href="/more">View details</a></p>', false],
  ['<p class="button-wrapper"><a class="button" href="/apply">Apply</a></p>', false],
  ['<p class="tile-title">Title <a href="/more">link</a></p>', false],
  ['<p>Details<sup><a href="#legal-1">1</a></sup></p>', false],
  ['<p>Details<a href="#legal-1"><sup>1</sup></a></p>', false],
])('underlines only inline links in vantage tile copy: %s', (html, underlined) => {
  expect(carouselRule).not.toBeNull();
  document.body.innerHTML = `<div class="carousel vantage"><div class="tile-content">${html}</div></div>`;
  expect(document.querySelectorAll(carouselRule[1].trim()).length > 0).toBe(underlined);
});

test.each([
  ['cards tile bottom', 'tile tile-photo', '<p class="link-wrapper"><a href="/more">Explore</a></p>', true],
  ['cards tile bottom', 'tile tile-photo', '<p class="button-wrapper"><a class="button" href="/apply">Apply</a></p>', false],
  ['cards tile bottom', 'tile', '<p class="link-wrapper"><a href="/more">Explore</a></p>', false],
  ['cards tile', 'tile tile-photo', '<p class="link-wrapper"><a href="/more">Explore</a></p>', false],
])('underlines photo tile CTAs only in bottom-aligned cards: %s / %s', (block, tile, html, underlined) => {
  expect(bottomTileRule).not.toBeNull();
  document.body.innerHTML = `<div class="${block}"><div class="${tile}"><div class="tile-content">${html}</div></div></div>`;
  expect(document.querySelectorAll(bottomTileRule[1].trim()).length > 0).toBe(underlined);
});
