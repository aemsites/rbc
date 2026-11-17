import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('default-content inline-link styles', () => {
  const css = readFileSync(resolve(__dirname, '../../styles/styles.css'), 'utf8');
  const rule = css.match(/(main \.default-content-wrapper[^{]+)\{\s*text-decoration:\s*underline;\s*\}/);

  test.each([
    ['<p>One benefit of <a href="/vantage">RBC Vantage</a>.</p>', true],
    ['<p>Un avantage de <strong><a href="/vantage">RBC Proximité</a></strong>.</p>', true],
    ['<p>See <a href="/details" data-external>details<svg></svg></a>.</p>', true],
    ['<p><a href="/apply" class="button">Apply</a></p>', false],
    ['<p class="button-wrapper"><a href="/apply">Apply</a></p>', false],
    ['<p class="link-wrapper"><a href="/more">Learn more</a></p>', false],
    ['<p><a href="/more" class="link">Learn more</a></p>', false],
    ['<p>Points<sup><a href="#legal-1" class="footnote">1</a></sup></p>', false],
    ['<p>Points<sup><a href="#legal-1">1</a></sup></p>', false],
    ['<p>Points<a href="#legal-1"><sup>1</sup></a></p>', false],
    ['<p><a href="/details" role="button">Details</a></p>', false],
    ['<p><a href="/details" class="tooltip-trigger">Details</a></p>', false],
  ])('selects ordinary prose without changing controls: %s', (html, underlined) => {
    expect(rule).not.toBeNull();
    const root = document.createElement('div');
    root.innerHTML = `<main><div class="default-content-wrapper">${html}</div></main>`;
    expect(root.querySelectorAll(rule[1].trim()).length > 0).toBe(underlined);
    root.querySelector('.default-content-wrapper').className = 'hero-copy';
    expect(root.querySelectorAll(rule[1].trim())).toHaveLength(0);
  });
});
