/* eslint-disable */
/* global WebImporter */
/**
 * Parsers for the rbcroyalbank.com PBA offer landing kit (/dms/pba/open-an-account offer-n-or-c),
 * used by new-bank-accounts-offers-canada, chequing-accounts-offers-mobile-prospect-lobby,
 * bank-account-credit-card-offers-canada and day-to-day-account-offer-mobile-prospect-lobby (+ FR).
 *
 * Each parser takes a source section and returns an Edge Delivery section <div> built from the blocks
 * the migrated offer pages already use (see content/ca/en/personal/bank-accounts/new-bank-accounts-offers-canada):
 *   lifestyle-banner      -> Hero (copy | image), Section Metadata background + promo
 *   .awards / confidence  -> intro line + Cards (icons, horizontal), layout 33-66, width l
 *   product callouts      -> Cards (product): one /products/ link per row + highlight keys
 *   qualify steps         -> h2 + Columns (shadow): label line, Step headings, copy
 *   #block-carousel       -> h2 + Carousel (tile)
 *   #partners             -> h2 + Carousel (tile)
 *   FAQ                   -> h2 + Accordion, layout 33-66
 *   #elevate-banking      -> Product Picker + Columns (rules) help strip, dark gradient
 */

const PRODUCT_CODES = {
  '004': 'signature-no-limit',
  '020': 'vip-banking',
  '022': 'day-to-day-banking',
  '066': 'advantage-banking-students',
  '099': 'advantage-banking',
};

const HIGHLIGHT_RULES = [
  [/credit card (annual fee )?rebate|rebate on (the )?annual|annual credit card fee|remise.*carte de crédit|frais annuels.*carte/i, 'card-rebate'],
  [/additional (cad )?accounts|comptes supplémentaires/i, 'additional-accounts'],
  [/e-transfer|virement/i, 'free-etransfer'],
  [/international money transfer|transferts internationaux/i, 'free-imt'],
  [/money transfers/i, 'free-etransfer'],
  [/tap|swipe/i, 'tap-debits'],
  [/unlimited|illimit/i, 'unlimited-debits'],
];

export const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();
const el = (document, tag, html) => { const e = document.createElement(tag); if (html !== undefined) e.innerHTML = html; return e; };
const block = (document, name, cells) => WebImporter.Blocks.createBlock(document, { name, cells });
const meta = (document, cells) => block(document, 'Section Metadata', cells);

function inlineHtml(node) {
  const c = node.cloneNode(true);
  c.querySelectorAll('b').forEach((b) => { const s = c.ownerDocument.createElement('strong'); s.innerHTML = b.innerHTML; b.replaceWith(s); });
  c.querySelectorAll('span').forEach((s) => s.replaceWith(...s.childNodes));
  c.querySelectorAll('br').forEach((br) => br.replaceWith(c.ownerDocument.createTextNode(' ')));
  return c.innerHTML.replace(/\s+/g, ' ').trim();
}

function img(document, src, alt = '') {
  const i = document.createElement('img');
  i.setAttribute('src', src);
  i.setAttribute('alt', alt);
  return i;
}

const PRODUCT_NAMES = [
  [/signature no limit|sans limite signature/i, 'signature-no-limit'],
  [/\bvip\b/i, 'vip-banking'],
  [/day to day banking|forfait bancaire quotidien|services bancaires courants/i, 'day-to-day-banking'],
  [/advantage banking.*student|avantage.*[ée]tudiant/i, 'advantage-banking-students'],
  [/advantage banking|forfait bancaire avantage/i, 'advantage-banking'],
  [/ion\+|ion plus/i, 'ion-plus-visa'],
  [/\bion visa\b/i, 'ion-visa'],
];

/** Product record path for an apply link (pid1 code) or, failing that, a product name. */
export function productPath(href, french, name = '') {
  const code = (href || '').match(/pid1=(\d{3})/)?.[1];
  const slug = (code && PRODUCT_CODES[code]) || PRODUCT_NAMES.find(([re]) => re.test(name))?.[1];
  return slug ? `/ca/${french ? 'fr' : 'en'}/products/${slug}` : null;
}

function visibleButton(root) {
  return [...root.querySelectorAll('a.btn')].find((a) => a.getBoundingClientRect?.().height > 0 || !a.closest('.mobile-only')) || root.querySelector('a.btn');
}

/** Section title band: h1 only */
export function pageTitle(section, { document }) {
  const s = el(document, 'div');
  const h1 = section.querySelector('h1');
  if (h1) s.append(el(document, 'h1', clean(h1.textContent)));
  return s;
}

/** Lifestyle banner -> Hero (copy | image) */
export function lifestyleBanner(section, { document, promo }) {
  const s = el(document, 'div');
  const copy = el(document, 'div');
  const snipe = section.querySelector('.snipe, .pill');
  if (snipe) copy.append(el(document, 'p', clean(snipe.textContent)));
  section.querySelectorAll('h2, h3').forEach((h) => {
    // only the amount is highlighted (the hero shows <em> in yellow); other bold words stay plain
    const html = inlineHtml(h).replace(/<strong>(.*?)<\/strong>/g, (m, inner) => (/\$|\d/.test(inner) ? `<em>${inner}</em>` : inner));
    const heading = el(document, h.tagName.toLowerCase(), html);
    copy.append(heading);
  });
  const note = [...section.querySelectorAll('p')].find((p) => !p.closest('.snipe') && /offer ends|offre (se termine|prend fin)|conditions/i.test(p.textContent));
  [...section.querySelectorAll('p')].filter((p) => p !== note && !p.closest('.snipe') && clean(p.textContent)).forEach((p) => copy.append(el(document, 'p', inlineHtml(p))));
  const button = visibleButton(section);
  if (button) copy.append(el(document, 'p', `<strong><a href="${button.getAttribute('href')}">${clean(button.textContent)}</a></strong>`));
  if (note) copy.append(el(document, 'p', `<em>:timer: ${inlineHtml(note)}</em>`));
  const art = [...section.querySelectorAll('img')].find((i) => !i.classList.contains('mobile-only')) || section.querySelector('img');
  const cells = art ? [[copy, img(document, art.getAttribute('src'), art.getAttribute('alt') || '')]] : [[copy]];
  s.append(block(document, 'Hero', cells));
  const m = { Background: 'linear-gradient(180deg, #edf7fc 75%, #fdfeff 100%)' };
  if (promo) m.promo = promo;
  s.append(meta(document, m));
  return s;
}

/** Awards strip / "Open with confidence" strip -> intro + Cards (icons, horizontal) */
export function iconStrip(section, { document, background }) {
  const s = el(document, 'div');
  const rows = [];
  const intro = [...section.querySelectorAll('p')].find((p) => !p.closest('.global-finance, .ratehub, .table-row') && clean(p.textContent));
  if (intro) s.append(el(document, 'p', clean(intro.textContent)));
  const items = section.querySelectorAll('.awards-content > div, .table-row');
  items.forEach((item) => {
    const icon = item.querySelector('img');
    const ps = [...item.querySelectorAll('p')];
    if (!ps.length) return;
    let body;
    if (ps.length === 1 && ps[0].querySelector('b, strong')) {
      body = el(document, 'p', inlineHtml(ps[0]).replace(/^(<strong>.*?<\/strong>)\s*/, '$1<br>'));
    } else {
      body = el(document, 'p', `<strong>${clean(ps[0].textContent)}</strong><br>${inlineHtml(ps[ps.length - 1])}`);
    }
    rows.push([icon ? img(document, icon.getAttribute('src'), '') : '', body]);
  });
  if (rows.length) s.append(block(document, 'Cards (icons, horizontal)', rows));
  const m = { layout: '33-66', width: 'l' };
  if (background) m.background = background;
  s.append(meta(document, m));
  return s;
}

/** Product callouts -> h2 + intro + Cards (product) */
export function productCards(section, { document, french }) {
  const s = el(document, 'div');
  const h2 = section.querySelector('h2');
  if (h2) s.append(el(document, 'h2', inlineHtml(h2)));
  const intro = h2 && h2.nextElementSibling?.tagName === 'P' ? h2.nextElementSibling : null;
  if (intro) s.append(el(document, 'p', inlineHtml(intro)));
  const rows = [];
  // callouts the page hides until another account is picked (data-hidden, set before cleanup)
  const callouts = [...section.querySelectorAll('.callout')].filter((c) => !c.closest('[data-hidden]'));
  callouts.forEach((callout) => {
    const href = [...callout.querySelectorAll('a[href*="pid1="]')].map((a) => a.getAttribute('href'))[0];
    const path = productPath(href, french, clean(callout.querySelector('h3')?.textContent));
    if (!path) return;
    const keys = [...callout.querySelectorAll('h4, .h5')].map((h) => {
      const rule = HIGHLIGHT_RULES.find(([re]) => re.test(h.textContent))
        || HIGHLIGHT_RULES.find(([re]) => re.test(h.nextElementSibling?.textContent || ''));
      return rule && rule[1];
    }).filter(Boolean);
    const link = el(document, 'p', `<a href="${path}">${path}</a>`);
    rows.push(keys.length ? [link, el(document, 'p', [...new Set(keys)].join(', '))] : [link]);
  });
  if (rows.length) s.append(block(document, 'Cards (product, featured, offer)', rows));
  // products without a record (e.g. a credit card in a bundle) stay authored cards
  const authored = callouts.filter((callout) => {
    const href = [...callout.querySelectorAll('a[href*="pid1="]')].map((a) => a.getAttribute('href'))[0];
    return callout.querySelector('h3') && !productPath(href, french, clean(callout.querySelector('h3')?.textContent));
  }).map((callout) => {
    const art = callout.querySelector('.top-image img, img');
    const body = el(document, 'div');
    const pill = callout.querySelector('.snipe, .pill');
    if (pill) body.append(el(document, 'p', `<u>${clean(pill.textContent)}</u>`));
    body.append(el(document, 'h3', clean(callout.querySelector('h3').textContent)));
    const list = el(document, 'ul');
    callout.querySelectorAll('h4, .h5').forEach((h) => {
      const next = h.nextElementSibling;
      list.append(el(document, 'li', `<strong>${clean(h.textContent)}</strong>${next && next.tagName === 'P' ? ` ${inlineHtml(next)}` : ''}`));
    });
    [...callout.querySelectorAll('.content-section > p, .callout-copy > p')].filter((p) => clean(p.textContent)).slice(0, 2)
      .forEach((p) => body.append(el(document, 'p', inlineHtml(p))));
    if (list.children.length) body.append(list);
    const cta = callout.querySelector('.callout-link a, a.btn');
    if (cta) body.append(el(document, 'p', `<strong><a href="${cta.getAttribute('href')}">${clean(cta.textContent)}</a></strong>`));
    return [art ? img(document, art.getAttribute('src'), art.getAttribute('alt') || '') : '', body];
  });
  if (authored.length) s.append(block(document, 'Cards', authored));
  s.append(meta(document, { background: '#f3f7f8' }));
  return s;
}

/** Bundle selector (#10) -> Bundle Selector: art + offer box | heading, then one row per account, card, note */
export function bundleOffer(section, { document, french }) {
  const s = el(document, 'div');
  const left = el(document, 'div');
  const art = section.querySelector('.cards-img-v2, .img-box img:not(.swap-light-bg):not(.swap-dark-bg)');
  if (art) left.append(img(document, art.getAttribute('src'), ''));
  const caption = section.querySelector('.card-details-offer-caption');
  if (caption) left.append(el(document, 'p', `<em><u>${inlineHtml(caption)}</u></em>`));
  section.querySelectorAll('.card-details-offer-content > p').forEach((p) => left.append(el(document, 'p', inlineHtml(p))));
  const more = section.querySelector('.card-details-offer-content > a');
  if (more) left.append(el(document, 'p', `<a href="${more.getAttribute('href')}">${clean(more.textContent)}</a>`));
  const right = el(document, 'div');
  const rows = [[left, right]];
  const half = [...section.querySelectorAll('.grid-half')].find((g) => g.querySelector('h3'));
  if (half) {
    const h3 = half.querySelector('h3');
    right.append(el(document, 'h3', clean(h3.textContent)));
    // the intro copy is what comes before the account toggle; the card lines after it go in the card row
    for (const c of half.children) {
      if (c.querySelector('.clickable-elem') || c.matches('.custom-toggle-buttons')) break;
      if (c.tagName === 'P' && clean(c.textContent)) right.append(el(document, 'p', inlineHtml(c)));
    }
    // one row per account: product | its bundle link | the card fee with it ($85 with SNL, $0 with VIP)
    half.querySelectorAll('.clickable-elem').forEach((c) => {
      const name = clean(c.querySelector(':scope > p')?.textContent);
      const path = productPath('', french, name);
      if (!path) return;
      const slug = path.split('/').pop() === 'vip-banking' ? 'rbc-vip-banking' : 'rbc-signature-no-limit-banking';
      const cta = half.querySelector(`a.btn.primary.${slug}`) || half.querySelector('a.btn.primary');
      const fee = half.querySelector(`.no-wrap.${slug}`);
      const feeNote = half.querySelector(`div.${slug}:not(.no-wrap)`);
      rows.push([
        el(document, 'p', `<a href="${path}">${path}</a>`),
        cta ? el(document, 'p', `<a href="${cta.getAttribute('href')}">${clean(cta.textContent)}</a>`) : '',
        fee ? el(document, 'p', `<strong>${clean(fee.textContent)}</strong> ${feeNote ? inlineHtml(feeNote) : ''}`) : '',
      ]);
    });
    // the card's name line (not the intro sentence that also names the card)
    const card = [...half.querySelectorAll('p')].find((p) => /mastercard|visa/i.test(p.textContent)
      && !p.closest('.clickable-elem') && clean(p.textContent).length < 80);
    if (card) {
      const cell = el(document, 'div');
      cell.append(el(document, 'p', `<strong>${clean(card.textContent)}</strong>`));
      const cardArt = card.nextElementSibling?.querySelector('img');
      if (cardArt) cell.append(el(document, 'p', `<img src="${cardArt.getAttribute('src')}" alt="">`));
      const regular = [...half.querySelectorAll('.no-wrap')].find((n) => !/rbc-(signature|vip)/.test(n.className) && !/\/mo\b/.test(n.textContent));
      const label = [...half.querySelectorAll('p.disclaimer')].find((p) => /annual fee|frais annuels/i.test(clean(p.textContent)));
      if (regular) cell.append(el(document, 'p', `${label ? clean(label.textContent) : 'Annual Fee'} <s>${clean(regular.textContent)}</s>`));
      [...half.querySelectorAll('p.disclaimer')].filter((p) => p !== label).forEach((p) => cell.append(el(document, 'p', `<sub>${inlineHtml(p)}</sub>`)));
      rows.push(['card', cell]);
    }
    const note = half.querySelector('.block-inner');
    if (note) rows.push(['note', el(document, 'p', inlineHtml(note))]);
  }
  s.append(block(document, 'Bundle Selector', rows));
  return s;
}

function stepColumns(document, root) {
  const cols = [...root.querySelectorAll('.block-inner')].map((box) => {
    const cell = el(document, 'div');
    [...box.children].forEach((c) => {
      if (c.matches('.snipe, .pill')) cell.append(el(document, 'p', `<em><u>${clean(c.textContent)}</u></em>`));
      else if (/^H[1-6]$/.test(c.tagName)) cell.append(el(document, 'h3', clean(c.textContent)));
      else if (c.tagName === 'P' && clean(c.textContent)) cell.append(el(document, 'p', inlineHtml(c)));
      else if (/^(UL|OL)$/.test(c.tagName)) {
        const list = el(document, c.tagName.toLowerCase());
        c.querySelectorAll(':scope > li').forEach((li) => list.append(el(document, 'li', inlineHtml(li))));
        cell.append(list);
      }
    });
    return cell;
  });
  return cols.length ? block(document, 'Columns (steps)', [cols]) : null;
}

/**
 * How to qualify -> h2 + Columns (steps), one column per step box. When the source switches
 * between several offers (#10: chequing $600, card $300, $100 bonus), the switch becomes
 * Tabs (sections, pills) and each offer a section shown for its tab. Returns one or more sections.
 */
export function qualifySteps(section, { document }) {
  const s = el(document, 'div');
  const h2 = section.querySelector('h2');
  if (h2) s.append(el(document, 'h2', inlineHtml(h2)));
  const panels = [...section.querySelectorAll('.dynamic-content[class*="how-to-"]')];
  const tiles = [...section.querySelectorAll('.custom-toggle-buttons2 a, .custom-toggle-buttons2 h5')]
    .filter((t) => t.tagName === 'A' || !t.closest('a'));
  if (panels.length < 2 || tiles.length < panels.length) {
    const steps = stepColumns(document, section);
    if (steps) s.append(steps);
    return s;
  }
  const keys = panels.map((p) => p.className.match(/how-to-([a-z-]+)/)[1]);
  s.append(block(document, 'Tabs (sections, pills)', tiles.slice(0, panels.length).map((tile, i) => [
    el(document, 'p', `<a href="#${keys[i]}">${inlineHtml(tile.querySelector('h5') || tile)}</a>`),
    el(document, 'p', i ? keys[i] : `${keys[i]}, default`),
  ])));
  const out = [s];
  panels.forEach((panel, i) => {
    const p = el(document, 'div');
    const title = panel.querySelector('h3, h4');
    if (title) p.append(el(document, 'h3', inlineHtml(title)));
    const steps = stepColumns(document, panel);
    if (steps) p.append(steps);
    p.append(meta(document, { tab: i ? keys[i] : `${keys[i]}, default` }));
    out.push(p);
  });
  return out;
}

/** Text carousel (#block-carousel) -> Carousel (tile) on the dark band; partner offers (#partners) -> Cards (tile) */
export function tileCarousel(section, { document, partners }) {
  const s = el(document, 'div');
  const h2 = section.querySelector('h2');
  if (h2) s.append(el(document, 'h2', inlineHtml(h2)));
  const seen = new Set();
  const items = (partners
    ? [...section.querySelectorAll('.exclusive-offer-item, .block-inner')].filter((i) => i.querySelector('.img-container img, img.logo-img'))
    : [...section.querySelectorAll('.carousel-body > div')])
    .filter((item) => {
      const key = clean(item.querySelector('h3, h4')?.textContent);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const rows = items.map((item) => {
    const cell = el(document, 'div');
    const logo = partners && item.querySelector('.img-container img, img.logo-img');
    if (logo) cell.append(img(document, logo.getAttribute('src'), logo.getAttribute('alt') || ''));
    const title = item.querySelector('h3, h4');
    if (title) cell.append(el(document, 'h3', inlineHtml(title)));
    [...item.querySelectorAll('p, h5')].filter((p) => !p.querySelector('a.standalone-link, a[class*="standalone-link"], a.exclusive-offer-item-btn, a.underline') && clean(p.textContent))
      .forEach((p) => cell.append(el(document, 'p', inlineHtml(p))));
    const link = item.querySelector('a.standalone-link, a[class*="standalone-link"], a.exclusive-offer-item-btn, a.underline');
    if (link) cell.append(el(document, 'p', `<a href="${link.getAttribute('href')}">${clean(link.textContent)}</a>`));
    // colours and background art were read off the live page (data-tile / data-bg) before cleanup
    const tile = item.closest('[data-tile]')?.getAttribute('data-tile') || (partners ? 'navy' : 'white');
    const bg = item.getAttribute('data-bg');
    if (bg) cell.append(img(document, bg, ''));
    return [cell, el(document, 'p', tile)];
  }).filter((r) => clean(r[0].textContent));
  if (rows.length) s.append(block(document, partners ? 'Cards (tile)' : 'Carousel (tile)', rows));
  if (!partners) s.append(meta(document, { background: 'linear-gradient(to bottom, #003168, #0061ce)', style: 'dark-background' }));
  return s;
}

/** Sticky offer bar (aside.sticky-nav__custom, #custom-nav) -> Sticky Bar (offer): copy | offer | button */
export function stickyOffer(section, { document }) {
  const s = el(document, 'div');
  const visible = (n) => !n.closest('[data-hidden], .vip-content, .offer-mob');
  const ps = [...section.querySelectorAll('p')].filter((p) => visible(p) && clean(p.textContent));
  const offer = ps.find((p) => /^\+|get up to|obtenez jusqu|in value|en valeur/i.test(clean(p.textContent)));
  const copy = el(document, 'div');
  ps.filter((p) => p !== offer).forEach((p, i) => copy.append(el(document, 'p', i ? inlineHtml(p) : `<strong>${clean(p.textContent)}</strong>`)));
  const button = [...section.querySelectorAll('a.btn')].find(visible);
  const cells = [copy];
  if (offer) cells.push(el(document, 'p', inlineHtml(offer)));
  if (button) cells.push(el(document, 'p', `<strong><a href="${button.getAttribute('href')}">${clean(button.textContent)}</a></strong>`));
  s.append(block(document, 'Sticky Bar (offer)', [cells]));
  return s;
}

/** FAQ -> h2 + Accordion, layout 33-66 */
export function faq(section, { document }) {
  const s = el(document, 'div');
  const h2 = section.querySelector('h2');
  if (h2) s.append(el(document, 'h2', clean(h2.textContent)));
  const rows = [...section.querySelectorAll('.accordion-panel')].map((panel) => {
    const q = clean(panel.querySelector('.collapse-toggle, button')?.textContent);
    const answer = el(document, 'div');
    const inner = panel.querySelector('.collapse-inner') || panel.querySelector('.collapse-content');
    if (inner) answer.append(...[...inner.children].map((c) => c.cloneNode(true)));
    return [q, answer];
  }).filter(([q]) => q);
  if (rows.length) s.append(block(document, 'Accordion', rows));
  s.append(meta(document, { layout: '33-66' }));
  return s;
}

/** Elevate your everyday banking -> Product Picker + help Columns (rules) */
export function elevate(section, { document, french }) {
  const s = el(document, 'div');
  const intro = el(document, 'div');
  const h2 = section.querySelector('h2');
  if (h2) intro.append(el(document, 'h2', clean(h2.textContent)));
  const desc = section.querySelector('.section-description');
  if (desc) intro.append(el(document, 'p', inlineHtml(desc)));
  const rows = [[intro]];
  section.querySelectorAll('[class*="account-block"]').forEach((acct) => {
    const href = [...acct.querySelectorAll('a[href*="pid1="]')].map((a) => a.getAttribute('href'))[0];
    const path = productPath(href, french);
    if (!path) return;
    const keys = [...acct.querySelectorAll('li')].map((li) => {
      const rule = HIGHLIGHT_RULES.find(([re]) => re.test(li.textContent));
      return rule && rule[1];
    }).filter(Boolean);
    rows.push([el(document, 'p', `<a href="${path}">${path}</a>`), el(document, 'p', [...new Set(keys)].join(', '))]);
  });
  if (rows.length > 1) s.append(block(document, 'Product Picker', rows));
  const help = section.querySelector('.additional-help, [class*="help"]') || [...section.querySelectorAll('h3')].find((h) => /help|aide/i.test(h.textContent))?.parentElement;
  if (help) {
    const cols = [];
    const title = [...help.querySelectorAll('h3')].find((h) => /help|aide/i.test(h.textContent));
    if (title) cols.push(el(document, 'h3', clean(title.textContent)));
    help.querySelectorAll('h4').forEach((h4) => {
      const cell = el(document, 'div');
      cell.append(el(document, 'h3', clean(h4.textContent)));
      let n = h4.nextElementSibling;
      while (n && n.tagName !== 'H4') {
        if (n.tagName === 'P' && clean(n.textContent)) cell.append(el(document, 'p', inlineHtml(n)));
        n = n.nextElementSibling;
      }
      cols.push(cell);
    });
    if (cols.length > 1) s.append(block(document, 'Columns (rules)', [cols]));
  }
  s.append(meta(document, { background: 'linear-gradient(135deg, #003168 0%, #001a3d 100%)', style: 'dark-background' }));
  return s;
}

/* --- Day to Day offer kit (banner-400), modelled on /ca/en/personal/bank-accounts/no-fee-bank-account-offer-in-canada --- */

/**
 * banner-400 -> Hero (dark) over the banner photo: the source's pill-styled h1 is the eyebrow and
 * the offer line the page's h1, as the lobby page shows no title band.
 */
export function d2dBanner(section, { document }) {
  const copy = el(document, 'div');
  const bg = section.getAttribute('data-bg');
  if (bg) copy.append(img(document, bg, ''));
  const pill = section.querySelector('h1');
  if (pill) copy.append(el(document, 'p', clean(pill.textContent)));
  section.querySelectorAll('h2, h3').forEach((h, i) => copy.append(el(document, i ? 'h2' : 'h1', inlineHtml(h))));
  const end = section.querySelector('.offer-end');
  if (end) copy.append(el(document, 'p', `<em>:timer: ${clean(end.textContent)}</em>`));
  const must = section.querySelector('.must-open');
  if (must) copy.append(el(document, 'p', `<sub>${inlineHtml(must)}</sub>`));
  const hero = el(document, 'div');
  hero.append(block(document, 'Hero (dark)', [[copy]]));
  return [hero];
}

/** Intro band (h2 + copy) */
export function introBand(section, { document }) {
  const s = defaultContent(section, { document });
  s.append(meta(document, { background: '#f5f8f9', style: 'contained' }));
  return s;
}

const MODAL_BUTTONS = [
  [/modal-d2d_open|modal-d2d-btn/, 'd2d'],
  [/modal_D2D_open/, 'd2d-features'],
  [/snlb_open|modal-sig-btn/, 'sig'],
  [/vip_open|modal-vip-btn/, 'vip'],
];

function modalLink(button, french) {
  const name = MODAL_BUTTONS.find(([re]) => re.test(button.className))?.[1];
  return name ? `/ca/${french ? 'fr' : 'en'}/modals/${name}` : null;
}

/** Account callout -> Columns (orange) + Columns (rules, center) + fee line, CTA and features link */
export function d2dCallout(section, { document, french }) {
  const s = el(document, 'div');
  const callout = section.querySelector('.callout');
  if (!callout) return s;
  const head = el(document, 'div');
  const first = callout.querySelector('.callout-copy');
  const kicker = first?.querySelector(':scope > p');
  if (kicker) head.append(el(document, 'p', clean(kicker.textContent)));
  const pill = first?.querySelector('.snipe, .pill');
  if (pill) head.append(el(document, 'p', `<strong><u>${clean(pill.textContent)}</u></strong>`));
  const h3 = first?.querySelector('h3');
  if (h3) head.append(el(document, 'h3', clean(h3.textContent)));
  s.append(block(document, 'Columns (orange)', [[head]]));
  const features = [...callout.querySelectorAll('.custom-col-wpr .custom-col-3, .desktop-only > div')].filter((f) => f.querySelector('h4'));
  if (features.length) {
    s.append(block(document, 'Columns (rules, center)', [features.map((f) => {
      const cell = el(document, 'div');
      cell.append(el(document, 'h4', inlineHtml(f.querySelector('h4'))));
      f.querySelectorAll('p').forEach((p) => cell.append(el(document, 'p', inlineHtml(p))));
      return cell;
    })]));
  }
  const fee = [...callout.querySelectorAll('.callout-copy p')].find((p) => /monthly fee for a year|\$4|frais mensuels/i.test(p.textContent) && p !== kicker);
  if (fee) {
    const p = el(document, 'p', inlineHtml(fee));
    const button = fee.querySelector('button');
    const href = button && modalLink(button, french);
    if (href) p.innerHTML = p.innerHTML.replace(clean(button.textContent), `<a href="${href}">${clean(button.textContent)}</a>`);
    s.append(p);
  }
  const cta = callout.querySelector('a.btn.primary');
  if (cta) s.append(el(document, 'p', `<strong><a href="${cta.getAttribute('href')}">${clean(cta.textContent)}</a></strong>`));
  callout.querySelectorAll('.view-additional-detail button').forEach((b) => {
    const href = modalLink(b, french);
    if (href) s.append(el(document, 'p', `<a href="${href}">${clean(b.textContent)}</a>`));
  });
  s.append(meta(document, { background: '#f5f8f9', style: 'shadow', width: 'm' }));
  return s;
}

/** more-benefits -> label + h2 + Cards (icons, bordered) with :number-N: icons */
export function d2dSteps(section, { document }) {
  const s = el(document, 'div');
  const pill = section.querySelector('.more-benefits .pill');
  if (pill) s.append(el(document, 'p', `<strong><u>${clean(pill.textContent)}</u></strong>`));
  const h2 = section.querySelector('.more-benefits h2');
  if (h2) s.append(el(document, 'h2', clean(h2.textContent)));
  const rows = [...section.querySelectorAll('.more-benefits .box')].map((box, i) => {
    const cell = el(document, 'div');
    box.querySelectorAll('p, ul').forEach((n) => {
      if (n.tagName === 'P' && n.closest('ul')) return;
      if (n.tagName === 'UL') {
        const list = el(document, 'ul');
        n.querySelectorAll('li').forEach((li) => list.append(el(document, 'li', inlineHtml(li))));
        cell.append(list);
      } else cell.append(el(document, 'p', inlineHtml(n)));
    });
    return [el(document, 'p', `:number-${i + 1}:`), cell];
  });
  if (rows.length) s.append(block(document, 'Cards (icons, bordered)', rows));
  const terms = section.querySelector('.more-benefits .right > p');
  if (terms) s.append(el(document, 'p', `<sub>${inlineHtml(terms)}</sub>`));
  s.append(meta(document, { layout: '33-66', background: '#f5f8f9' }));
  return s;
}

/** Fallback: keep headings, copy, lists, images and links as default content */
export function defaultContent(section, { document }) {
  const s = el(document, 'div');
  section.querySelectorAll('h1, h2, h3, h4, p, ul, ol, img').forEach((n) => {
    if (n.closest('ul, ol') && !/^(UL|OL)$/.test(n.tagName)) return;
    if (n.tagName === 'IMG') { s.append(img(document, n.getAttribute('src'), n.getAttribute('alt') || '')); return; }
    if (/^(UL|OL)$/.test(n.tagName)) { if (!n.parentElement.closest('ul, ol')) s.append(n.cloneNode(true)); return; }
    if (!clean(n.textContent)) return;
    const tag = n.tagName === 'H4' ? 'h3' : n.tagName.toLowerCase();
    s.append(el(document, tag, inlineHtml(n)));
  });
  return s;
}
