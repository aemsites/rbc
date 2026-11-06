/* eslint-disable */
/* global WebImporter */
/**
 * Parser for carousel-vantage. Base: carousel (existing block), variant "vantage" -> "Carousel (vantage)".
 * Source: https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html (#vantageCollapseContainer)
 *
 * Source shape (block-context/carousel-vantage/source.html; live page checked too):
 *   #vantageCollapseContainer > .accordion > .accordion-panel
 *     > button.collapse-toggle (collapse bar): img (rbc_vantage_logo.png) + .col-9 text line
 *     > .collapse-content > .collapse-inner
 *         > .desktop-only > .pos-rel > div > [img vantage-bg] + div > h1, .cs-content (copy + sup 21)
 *                         > .vantage-carousel > .vantage-carousel-item (x4) > [img] + div > h2, p | .cs-content
 *         > .mobile-only-flex (mobile copy; removed by the cleanup transformer, which also swaps the
 *           desktop Card Lock <video> for the mobile copy's still image)
 *   .is-content / p.is are hidden International-student copies (removed by the cleanup transformer;
 *   skipped here as well). The Avion and Virtual Visa Debit tile images are CSS backgrounds on the
 *   live page (TILE_IMAGES / inline style), inlined as <img> in the scraped snapshot.
 *
 * Output (content/docs/library/blocks/carousel.plain.html, Carousel (Vantage, Collapsible), as the source
 * starts collapsed behind its bar):
 *   row 1 (lead, one cell): logo img, p bar line, h2 heading, p copy
 *   rows 2..n (one per tile): h3 + p | tile image
 */
const ORIGIN = 'https://www.rbcroyalbank.com';
// tile class -> CSS background image (live page inline <style>)
const TILE_IMAGES = {
  avion: '/bank-accounts/students/offers/_assets-custom/images/vantage-avion-2.svg',
};

function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function inlineHtml(el, document) {
  const tmp = document.createElement('div');
  tmp.append(...[...el.childNodes].map((n) => n.cloneNode(true)));
  tmp.querySelectorAll('.offscreen, .is-content, .is, img, video, button').forEach((n) => n.remove());
  tmp.querySelectorAll('br').forEach((br) => br.replaceWith(document.createTextNode(' ')));
  tmp.querySelectorAll('sup').forEach((sup) => {
    [...sup.childNodes].filter((c) => c.nodeType === 3 && !c.nodeValue.trim()).forEach((c) => c.remove());
  });
  return clean(tmp.innerHTML).replace(/\s+(<sup)/g, '$1');
}

function para(document, html, tag = 'p') {
  const el = document.createElement(tag);
  el.innerHTML = html;
  return el;
}

function imageFromUrl(document, url, alt = '') {
  const img = document.createElement('img');
  img.setAttribute('src', /^https?:/i.test(url) ? url : `${ORIGIN}${url}`);
  img.setAttribute('alt', alt);
  return img;
}

/** copy paragraphs of a lead/tile body: visible p / .cs-content, International copies skipped */
function copyParas(body, document) {
  return [...body.querySelectorAll('p, .cs-content')]
    .filter((n) => !n.closest('.is-content') && !n.classList.contains('is') && !n.classList.contains('is-content'))
    .filter((n) => !n.querySelector('.cs-content'))
    .filter((n) => clean(n.textContent))
    .map((n) => para(document, inlineHtml(n, document)));
}

export default function parse(element, { document }) {
  const cells = [];

  // ---- lead row
  const lead = [];
  const bar = element.querySelector('button.collapse-toggle, .collapse-toggle');
  if (bar) {
    const logo = bar.querySelector('img');
    if (logo) lead.push(logo);
    const lineEl = bar.querySelector('.col-9') || bar;
    const line = clean(lineEl.textContent);
    if (line) lead.push(para(document, line));
  }
  const scope = element.querySelector('.desktop-only') || element.querySelector('.collapse-inner') || element;
  const leadBox = scope.querySelector('.pos-rel') || scope;
  const heading = [...leadBox.querySelectorAll('h1, h2')].find((h) => !h.closest('.vantage-carousel-item'));
  if (heading) {
    lead.push(para(document, inlineHtml(heading, document), 'h2'));
    const body = heading.parentElement;
    lead.push(...copyParas(body, document));
  }
  if (lead.length) cells.push([lead]);

  // ---- tiles (one copy only: desktop when present, mobile items only used for still images)
  const mobile = element.querySelector('.mobile-only-flex');
  const items = [...scope.querySelectorAll('.vantage-carousel-item')].filter((it) => !mobile || !mobile.contains(it));
  const mobileItems = mobile ? [...mobile.querySelectorAll('.vantage-carousel-item')] : [];

  items.forEach((item, i) => {
    const h = item.querySelector('h1, h2, h3, h4');
    const content = [];
    if (h) {
      content.push(para(document, inlineHtml(h, document), 'h3'));
      content.push(...copyParas(h.parentElement, document));
    }

    let img = item.querySelector('img');
    if (!img) {
      const style = item.getAttribute('style') || '';
      const m = /background(?:-image)?\s*:[^;]*url\(\s*['"]?([^'")]+)['"]?\s*\)/i.exec(style);
      const known = Object.keys(TILE_IMAGES).find((cls) => item.classList.contains(cls));
      const still = mobileItems[i] && mobileItems[i].querySelector('img');
      if (m) img = imageFromUrl(document, m[1].replace(/\?.*$/, ''));
      else if (known) img = imageFromUrl(document, TILE_IMAGES[known]);
      else if (still) img = still.cloneNode(true);
    }

    if (!content.length && !img) return;
    cells.push([content, img || '']);
  });

  const block = WebImporter.Blocks.createBlock(document, { name: 'Carousel (vantage, collapsible)', cells });
  element.replaceWith(block);
}
