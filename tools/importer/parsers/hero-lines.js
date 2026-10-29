/* eslint-disable */
/* global WebImporter */
/**
 * Parser for hero-lines. Base: hero (existing block), variant "lines" -> "Hero (lines)".
 * Source: https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html (#custom-banner)
 *
 * Source shape (block-context/hero-lines/source.html):
 *   section#custom-banner > .section-inner > .grid-wpr
 *     > .grid-two-thirds: h2 (with <span>Get AirPods 4<sup>1</sup></span>), p, p.disclaimer,
 *       a.btn (Open Account), p.disclaimer > img (timer icon) + span (offer note)
 *     > .grid-one-third > img (AirPods image)
 *   (#custom-banner > img energy lines + img.mobile-only are removed by the cleanup transformer;
 *    the parser only reads the two grid columns, so it ignores them either way.)
 *
 * Output (content/docs/library/blocks/hero.plain.html, Hero: content beside product image):
 *   row 1: cell 1 = h2, p..., p > strong > a (button), p > em ":timer: note" | cell 2 = image
 */
function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

export default function parse(element, { document }) {
  const contentCol = element.querySelector('.grid-two-thirds') || element;
  const imageCol = element.querySelector('.grid-one-third');

  const content = [];
  [...contentCol.children].forEach((child) => {
    const tag = child.tagName;
    if (/^H[1-6]$/.test(tag)) {
      const h = document.createElement('h2');
      h.innerHTML = child.innerHTML;
      // the highlighted phrase ("Get AirPods 4") is a yellow span on live; the block library has no
      // heading highlight, so it stays plain heading text (italic would render as italic)
      h.querySelectorAll('span:not(.offscreen)').forEach((span) => span.replaceWith(...span.childNodes));
      content.push(h);
    } else if (tag === 'A') {
      // primary button -> bold link
      const p = document.createElement('p');
      const strong = document.createElement('strong');
      const a = document.createElement('a');
      a.setAttribute('href', child.getAttribute('href') || '');
      a.textContent = clean(child.textContent);
      strong.append(a);
      p.append(strong);
      content.push(p);
    } else if (tag === 'P') {
      if (!clean(child.textContent)) return;
      const icon = child.querySelector(':scope > img');
      if (!icon) {
        content.push(child);
        return;
      }
      // timer icon + offer note -> italic note with the :timer: token
      icon.remove();
      const span = child.querySelector(':scope > span');
      const em = document.createElement('em');
      em.append(...(span || child).childNodes);
      em.innerHTML = `:timer: ${clean(em.innerHTML)}`;
      const p = document.createElement('p');
      p.append(em);
      content.push(p);
    }
  });

  const img = imageCol ? imageCol.querySelector('img') : null;
  const cells = [[content, img || '']];

  const block = WebImporter.Blocks.createBlock(document, { name: 'Hero (lines)', cells });
  element.replaceWith(block);
}
