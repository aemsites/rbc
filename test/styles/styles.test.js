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

describe('article inline-link styles', () => {
  const css = readFileSync(resolve(__dirname, '../../templates/article/article.css'), 'utf8');
  const rule = css.match(/(\.article main > \.section\.article-body[^{]+)\{\s*font-weight:\s*inherit;\s*text-decoration:\s*underline;\s*\}/);

  test.each([
    ['<p>Read <a href="/details">the details</a>.</p>', true],
    ['<ul><li>Lire <strong><a href="/details">les détails</a></strong>.</li></ul>', true],
    ['<ul><li>Savings<a href="#legal-1"><sup>1</sup></a></li></ul>', false],
    ['<p>Épargne<sup><a href="#legal-1">1</a></sup></p>', false],
    ['<p>Savings<sup><a href="#legal-1" class="footnote">1</a></sup></p>', false],
    ['<p>Savings<a href="#legal-1" class="footnote">1</a></p>', false],
    ['<p><a href="/apply" class="button">Apply</a></p>', false],
  ])('underlines prose links but not legal markers or buttons: %s', (html, underlined) => {
    expect(rule).not.toBeNull();
    const root = document.createElement('div');
    root.innerHTML = `<div class="article"><main><div class="section article-body">${html}</div></main></div>`;
    expect(root.querySelectorAll(rule[1].trim()).length > 0).toBe(underlined);
    root.querySelector('.article-body').classList.add('article-end');
    expect(root.querySelectorAll(rule[1].trim())).toHaveLength(0);
  });
});

describe('default-content underlined headings', () => {
  const css = readFileSync(resolve(__dirname, '../../styles/styles.css'), 'utf8');
  const rule = css.match(/(main > \.section:not\(\.dark-background\) > \.default-content-wrapper [^{]+ u)\s*\{\s*color:\s*var\(--rbc-blue\);\s*\}/);
  const plain = css.match(/(main > \.section > \.default-content-wrapper [^{]+ u)\s*\{\s*text-decoration:\s*none;\s*\}/);

  test.each([
    ['section', '<h2><u>Elevate Your Everyday Banking</u></h2>', true],
    ['section', '<h3>Get <u>$600</u> today</h3>', true],
    ['section', '<p><em><u>LIMITED-TIME OFFER</u></em></p>', false],
    ['section dark-background', '<h2><u>Elevate</u></h2>', false],
  ])('turns underlined heading text blue in %s: %s', (sectionClass, html, blue) => {
    expect(rule).not.toBeNull();
    document.body.innerHTML = `<main><div class="${sectionClass}"><div class="default-content-wrapper">${html}</div></div></main>`;
    expect(document.querySelectorAll(rule[1]).length > 0).toBe(blue);
    expect(document.querySelectorAll(plain[1]).length > 0).toBe(html.startsWith('<h'));
  });
});
