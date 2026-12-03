/* eslint-disable */
/* global WebImporter */
// Offer terms and conditions: one left-aligned section (Width m, Style left), the source title as h1.

import vipCleanup, { pageInfo } from './transformers/vip-cleanup.js';

const PAGE_TEMPLATE = {
  name: 'offer-terms',
  urls: [
    'https://www.rbcroyalbank.com/bank-accounts/students/offers/terms-and-conditions.html',
    'https://www.rbcroyalbank.com/fr/comptes-bancaires/etudiants/offres/termes-et-conditions.html',
  ],
  description: 'Promotional offer terms and conditions (long-form legal copy)',
  blocks: [],
};

const ROOT = {
  en: [['Personal', 'https://www.rbcroyalbank.com'], ['Bank Accounts', 'https://www.rbcroyalbank.com/ca/en/personal/bank-accounts']],
  fr: [['Services bancaires personnels', 'https://www.rbcbanqueroyale.com'], ['Comptes bancaires', 'https://www.rbcroyalbank.com/ca/fr/personal/comptes-bancaires']],
};

const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();

export default {
  transform: (payload) => {
    const { document, url, params } = payload;
    const main = document.body;
    const { path, french } = pageInfo(payload);
    const title = clean(document.title).replace(/^(Royal Bank of Canada|Banque Royale du Canada)\s*/i, '');
    const items = [...ROOT[french ? 'fr' : 'en'], [title, `https://www.rbcroyalbank.com${path}`]];
    params.metadata = {
      title,
      breadcrumb: 'none',
      header: 'campaign',
      'page-type': 'resources',
      'json-ld': JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
      }),
    };

    vipCleanup('beforeTransform', main, payload);

    const source = main.querySelector('section') || main;
    const section = document.createElement('div');
    const heading = source.querySelector('h1, h2');
    if (heading) {
      heading.querySelectorAll('br').forEach((br) => br.replaceWith(document.createTextNode(' ')));
      const h1 = document.createElement('h1');
      h1.textContent = clean(heading.textContent);
      heading.replaceWith(h1);
    }
    // h4 section headings -> h3; a paragraph that opens with a quoted defined term gets it in bold
    source.querySelectorAll('h4, h5').forEach((h) => {
      const h3 = document.createElement('h3');
      h3.innerHTML = h.innerHTML;
      h.replaceWith(h3);
    });
    // numbered parts: ol > li that open with a bold span become "N. Title" h3s followed by their copy
    source.querySelectorAll('ol, ul.numbered-list').forEach((ol) => {
      const items = [...ol.children].filter((li) => li.tagName === 'LI');
      if (!items.length || !items.every((li) => li.firstElementChild?.matches('span.text-bold, strong, b'))) return;
      const start = Number(ol.getAttribute('start')) || 1;
      const parts = [];
      items.forEach((li, i) => {
        const h3 = document.createElement('h3');
        h3.textContent = `${start + i}. ${clean(li.firstElementChild.textContent).replace(/\s*:$/, '')}`;
        li.firstElementChild.remove();
        parts.push(h3);
        let run = null;
        [...li.childNodes].forEach((n) => {
          if (n.nodeType === 1 && /^(P|UL|OL|TABLE|DIV|H[1-6])$/.test(n.tagName)) {
            run = null;
            parts.push(n);
          } else if (clean(n.textContent) || (n.nodeType === 1 && n.tagName !== 'BR')) {
            if (!run) { run = document.createElement('p'); parts.push(run); }
            run.append(n);
          }
        });
      });
      ol.replaceWith(...parts);
    });
    source.querySelectorAll('span.text-bold').forEach((span) => {
      if (span.closest('p') && span === span.closest('p').firstElementChild && /^[“"«]/.test(clean(span.textContent))) return;
      const strong = document.createElement('strong');
      strong.innerHTML = span.innerHTML;
      span.replaceWith(strong);
    });
    source.querySelectorAll('p > span:first-child').forEach((span) => {
      if (!/^[“"«]/.test(clean(span.textContent)) && !/^NOTE\s*:?$/i.test(clean(span.textContent))) return;
      const strong = document.createElement('strong');
      strong.innerHTML = span.innerHTML;
      span.replaceWith(strong);
    });
    source.querySelectorAll('span').forEach((span) => span.replaceWith(...span.childNodes));
    const flatten = (el) => [...el.children].flatMap((c) => (c.tagName === 'DIV' ? flatten(c) : [c]));
    section.append(...flatten(source));
    section.append(WebImporter.Blocks.createBlock(document, { name: 'Section Metadata', cells: { Width: 'm', Style: 'left' } }));
    main.replaceChildren(section);

    vipCleanup('afterTransform', main, payload);
    WebImporter.rules.adjustImageUrls(main, url, params.originalURL);

    return [{
      element: main,
      path: WebImporter.FileUtils.sanitizePath(path),
      report: { title: document.title, template: PAGE_TEMPLATE.name, blocks: [] },
    }];
  },
};
