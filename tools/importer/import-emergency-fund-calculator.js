/* eslint-disable */
/* global WebImporter */

// PARSER IMPORTS
import emergencyFundCalculatorParser from './parsers/emergency-fund-calculator.js';
import disclaimersLegalParser from './parsers/disclaimers-legal.js';

// TRANSFORMER IMPORTS
import vipCleanup, { pageInfo } from './transformers/vip-cleanup.js';

const parsers = {
  'emergency-fund-calculator': emergencyFundCalculatorParser,
  'disclaimers-legal': disclaimersLegalParser,
};

// PAGE TEMPLATE CONFIGURATION - Embedded from page-templates.json
const PAGE_TEMPLATE = {
  name: 'emergency-fund-calculator',
  urls: [
    'https://www.rbcroyalbank.com/bank-accounts/savings-accounts/emergency-fund-calculator.html',
    'https://www.rbcroyalbank.com/fr/comptes-bancaires/comptes-depargne/calculatrice-de-fonds-durgence.html',
  ],
  description: 'Emergency fund calculator: title band, intro + calculator section, legal disclaimers',
  blocks: [
    { name: 'emergency-fund-calculator', instances: ['#calc.formBox'] },
    { name: 'disclaimers-legal', instances: ['section.disclaimer'] },
  ],
};

const BREADCRUMBS = {
  en: [
    ['Personal', 'https://www.rbcroyalbank.com'],
    ['Bank Accounts', 'https://www.rbcroyalbank.com/ca/en/personal/bank-accounts'],
    ['Savings Accounts', 'https://www.rbcroyalbank.com/ca/en/personal/bank-accounts/savings-accounts'],
  ],
  fr: [
    ['Services bancaires personnels', 'https://www.rbcbanqueroyale.com'],
    ['Comptes bancaires', 'https://www.rbcroyalbank.com/ca/fr/personal/comptes-bancaires'],
    ['Comptes d’épargne', 'https://www.rbcroyalbank.com/ca/fr/personal/comptes-bancaires/comptes-depargne'],
  ],
};

function breadcrumbJsonLd(title, path, french) {
  const items = [...BREADCRUMBS[french ? 'fr' : 'en'], [title, `https://www.rbcroyalbank.com${path}`]];
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [{
      '@type': 'BreadcrumbList',
      itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
    }],
  });
}

export default {
  transform: (payload) => {
    const { document, url, params } = payload;
    const main = document.body;
    const { path, french } = pageInfo(payload);
    const h1 = document.querySelector('#dvl-wpr > main h1, main h1');
    const title = (h1?.textContent || '').replace(/\s+/g, ' ').trim();

    params.metadata = {
      header: 'campaign',
      footer: 'campaign',
      'page-type': 'tools & calculators',
      'json-ld': breadcrumbJsonLd(title, path, french),
    };

    vipCleanup('beforeTransform', main, payload);

    // Sections: title | intro + calculator | legal
    const headings = main.querySelector('.section-headings');
    const calc = main.querySelector('#calc.formBox');
    const legal = main.querySelector('section.disclaimer');
    const blocks = [];
    if (calc) { parsers['emergency-fund-calculator'](calc, { document, url, params }); blocks.push('emergency-fund-calculator'); }
    if (legal) { parsers['disclaimers-legal'](legal, { document, url, params }); blocks.push('disclaimers-legal'); }

    const titleSection = document.createElement('div');
    const pageH1 = main.querySelector('h1');    if (pageH1) titleSection.append(pageH1);
    const calcSection = document.createElement('div');
    if (headings) calcSection.append(...headings.children);
    const calcBlock = main.querySelector('table');
    if (calcBlock) calcSection.append(calcBlock);
    const legalSection = document.createElement('div');
    const legalBlock = [...main.querySelectorAll('table')].find((t) => t !== calcBlock);
    if (legalBlock) legalSection.append(legalBlock);

    main.replaceChildren(titleSection, document.createElement('hr'), calcSection, document.createElement('hr'), legalSection);
    vipCleanup('afterTransform', main, payload);

    WebImporter.rules.transformBackgroundImages(main, document);
    WebImporter.rules.adjustImageUrls(main, url, params.originalURL);

    return [{
      element: main,
      path: WebImporter.FileUtils.sanitizePath(path),
      report: { title: document.title, template: PAGE_TEMPLATE.name, blocks },
    }];
  },
};
