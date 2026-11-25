import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('columns link underlines', () => {
  const css = readFileSync(resolve(__dirname, '../../../blocks/columns/columns.css'), 'utf8');
  const rule = css.match(/([^{}]+)\{\s*text-decoration:\s*underline;\s*\}/);

  test.each([
    ['<p>Open an <a href="/advantage">RBC Advantage Banking account</a> today.</p>', true],
    ['<p>Transfers<a href="/offer#legal-27"><sup>27</sup></a> included.</p>', false],
    ['<p>Transfers<sup><a href="/offer#legal-27">27</a></sup> included.</p>', false],
    ['<p>Read <a href="#legal-1" class="footnote">1</a>.</p>', false],
  ])('underlines copy links but not legal superscripts: %s', (html, underlined) => {
    const block = document.createElement('div');
    block.className = 'columns';
    block.innerHTML = html;
    expect(block.querySelectorAll(rule[1].trim()).length > 0).toBe(underlined);
  });
});
