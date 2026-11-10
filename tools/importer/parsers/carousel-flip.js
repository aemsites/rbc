/* eslint-disable */
/* global WebImporter */
/**
 * Parser for carousel-flip. Base: carousel (existing block), variant "flip" -> "Carousel (flip)".
 * Source: https://www.rbcroyalbank.com/bank-accounts/students/offers/index.html and the FR page
 *   /fr/comptes-bancaires/etudiants/offres/index.html (#everyday .glider-wpr)
 *
 * Source shape (live DOM):
 *   .glider-track > div.tile.glider-item.card-<name> (display: none when retired)
 *     > .card > .card-inner
 *       > .card-front: [.img > img | > img] (art), .copy > h4 (title), [img logo], p (teaser),
 *           button.flip-btn ("Explore More"); most fronts paint a photo as a CSS background
 *       > .card-back: [img logo], [.snipe.pill > span "LIMITED TIME OFFER"], h3 (title),
 *           p.heading|p.p1 > strong (headline) + p.subheading|p.p2 (detail), p (copy),
 *           a.standalone-link-custom ("Learn More"), button.flip-btn
 *
 * Output (content/docs/library/blocks/carousel.plain.html, Carousel (Flip); blocks/carousel/flip.js),
 * one row per card, 2 cells (the block colours every card navy):
 *   front: [p > art picture first] | h3 title | [p > logo] | p teaser | [p > photo picture last]
 *   back:  [p > logo] | [p > em pill] | h3 title | p > strong headline | p detail ... | p > a link
 */
const ORIGIN = 'https://www.rbcroyalbank.com';

// per card class: the front photo live paints as a CSS background (absent from the DOM).
// FR overrides where its artwork differs.
const CARDS = {
  'card-avion-rewards': { photo: '/bank-accounts/students/offers/_assets-custom/images/2026/avion-rewards-tile.png' },
  'card-rbcdi': { photo: '/bank-accounts/students/offers/_assets-custom/images/2026/gosmart-bnr-img-mob.png' },
  'card-leo': { photo: '/credit-cards/transformer/img/cards/glider-leo-img.jpg' },
  'card-live-nation': { photo: '/bank-accounts/students/offers/_assets-custom/images/2026/live-nation-tile.png' },
  'card-doordash': { photo: '/bank-accounts/students/offers/_assets-custom/images/new-doordash-img.jpg' },
  'card-sloc': { photo: '/bank-accounts/students/offers/_assets-custom/images/2026/rbcstlc_new_tile.png' },
};
const CARDS_FR = {
  'card-avion-rewards': { photo: '/bank-accounts/students/offers/_assets-custom/images/2026/avion-rewards-tile-fr.png' },
  'card-doordash': { photo: '/bank-accounts/students/offers/_assets-custom/images/new-doordash-img-fr.jpg' },
};

// icons that are part of live's controls, not content
const CONTROL_IMG = /explore-more|chevron|close-btn/;

function clean(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function picture(document, src) {
  const p = document.createElement('p');
  const img = document.createElement('img');
  img.setAttribute('src', /^https?:/.test(src) ? src : `${ORIGIN}${src}`);
  img.setAttribute('alt', '');
  p.append(img);
  return p;
}

/** inline HTML: offscreen labels, control icons, comments and spans dropped; sup text trimmed */
function inlineHtml(node, document) {
  const tmp = document.createElement('div');
  tmp.append(...[...node.childNodes].map((n) => n.cloneNode(true)));
  tmp.querySelectorAll('.offscreen, img, button').forEach((n) => n.remove());
  const walker = document.createTreeWalker(tmp, 128 /* comments */);
  const comments = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) comments.push(n);
  comments.forEach((c) => c.remove());
  tmp.querySelectorAll('span').forEach((s) => s.replaceWith(...s.childNodes));
  tmp.querySelectorAll('sup').forEach((sup) => {
    [...sup.childNodes].filter((c) => c.nodeType === 3 && !c.nodeValue.trim()).forEach((c) => c.remove());
  });
  return clean(tmp.innerHTML).replace(/\s+(<sup)/g, '$1').replace(/<br>\s*/g, '<br>');
}

function para(document, html, wrap) {
  const p = document.createElement('p');
  p.innerHTML = wrap ? `<${wrap}>${html}</${wrap}>` : html;
  return p;
}

// front cell: art first, title, logo, teaser, photo last
function frontCell(front, card, document) {
  const cell = [];
  const inflow = front.querySelector(':scope > .img img, :scope > img');
  if (inflow && !CONTROL_IMG.test(inflow.getAttribute('src') || '')) cell.push(picture(document, inflow.getAttribute('src')));
  const copy = front.querySelector('.copy') || front;
  [...copy.children].forEach((el) => {
    if (/^H[1-6]$/.test(el.tagName)) {
      const h3 = document.createElement('h3');
      h3.innerHTML = inlineHtml(el, document);
      cell.push(h3);
    } else if (el.tagName === 'IMG' && !CONTROL_IMG.test(el.getAttribute('src') || '')) {
      cell.push(picture(document, el.getAttribute('src'))); // logo beside the title
    } else if (el.tagName === 'P' && clean(el.textContent)) {
      cell.push(para(document, inlineHtml(el, document)));
    }
  });
  if (card.photo) cell.push(picture(document, card.photo));
  return cell;
}

// back cell: logo, pill, title, headline/detail pairs, link
function backCell(back, document) {
  const cell = [];
  const walk = (parent) => {
    [...parent.children].forEach((el) => {
      if (el.tagName === 'BUTTON') return;
      if (el.tagName === 'IMG') {
        if (!CONTROL_IMG.test(el.getAttribute('src') || '')) cell.push(picture(document, el.getAttribute('src')));
      } else if (el.classList.contains('pill') || el.classList.contains('snipe')) {
        if (clean(el.textContent)) cell.push(para(document, clean(el.textContent), 'em'));
      } else if (/^H[1-6]$/.test(el.tagName)) {
        const h3 = document.createElement('h3');
        h3.innerHTML = inlineHtml(el, document);
        cell.push(h3);
      } else if (el.tagName === 'P') {
        if (!clean(el.textContent)) return;
        const strong = el.querySelector(':scope > strong');
        const allBold = strong && clean(strong.textContent) === clean(el.textContent);
        cell.push(allBold ? para(document, inlineHtml(strong, document), 'strong') : para(document, inlineHtml(el, document)));
      } else if (el.tagName === 'A' && el.getAttribute('href')) {
        const p = document.createElement('p');
        const a = document.createElement('a');
        a.setAttribute('href', el.getAttribute('href'));
        a.textContent = clean(el.textContent);
        p.append(a);
        cell.push(p);
      } else if (el.tagName === 'DIV') {
        walk(el);
      }
    });
  };
  walk(back);
  return cell;
}

export default function parse(element, { document, params }) {
  let isFr = false;
  try { isFr = /^\/fr(\/|$)/.test(new URL(params.originalURL).pathname); } catch (e) { /* EN */ }
  const view = document.defaultView;
  const tiles = [...element.querySelectorAll('.glider-item, .tile')]
    .filter((t, i, all) => !all.some((o) => o !== t && o.contains(t)));

  const cells = [];
  tiles.forEach((tile) => {
    // live hides retired cards in place (display: none on the tile)
    if (view && view.getComputedStyle && view.getComputedStyle(tile).display === 'none') return;
    const front = tile.querySelector('.card-front');
    const back = tile.querySelector('.card-back');
    if (!front || !back) return;
    const name = [...tile.classList].find((c) => /^card-/.test(c));
    const card = (isFr && CARDS_FR[name]) || CARDS[name] || {};
    // one row per card: front | back
    cells.push([frontCell(front, card, document), backCell(back, document)]);
  });

  const block = WebImporter.Blocks.createBlock(document, { name: 'Carousel (flip)', cells });
  element.replaceWith(block);
}
