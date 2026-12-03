/* eslint-disable */
/* global WebImporter */
/**
 * Parser for the emergency fund calculator. Base: emergency-fund-calculator (custom EDS block).
 * Source: https://www.rbcroyalbank.com/bank-accounts/savings-accounts/emergency-fund-calculator.html (+ FR)
 *
 * Source shape: #calc.formBox
 *   > form#spendingForm > h4, p.form-subheading, .calc-row x5 (label + description p + input#<id>),
 *     .calc-subtotal-row (total label), .btn-row a.submit-calc
 *   > .results > a.edit-amts, .results-heading-text ("Your Estimated ... Goal: <span.dynamic-result>"),
 *     .results-centered-subheading p, .result-callout x3
 * The chart series, period labels and error message live in emergency-fund-calc.js, so they are
 * written here per language.
 *
 * Output: `key | value` rows (see blocks/emergency-fund-calculator/emergency-fund-calculator.js).
 */
const FIELDS = {
  'housing-expenses': 'housing',
  'food-health': 'food',
  transportation: 'transport',
  essential: 'essential',
  'non-essential': 'non-essential',
};

const SCRIPT_COPY = {
  en: {
    'housing-series': 'Housing and Utility',
    'transport-series': 'Transportation',
    'food-series': 'Food & Health Essentials',
    'essential-series': 'Other essentials',
    'months-3': '3 Months (Dual Income)',
    'months-6': '6 Months (Single Income)',
    'months-9': '9 Months (Self-employed)',
    error: 'Please enter a valid amount.',
  },
  fr: {
    'housing-series': 'Dépenses liées au logement et aux services publics',
    'transport-series': 'Transport',
    'food-series': 'Alimentation et produits de santé de base',
    'essential-series': 'Autres éléments essentiels',
    'months-3': '3 mois (deux revenus)',
    'months-6': '6 mois (un seul revenu)',
    'months-9': '9 mois (travailleur autonome)',
    error: 'Entrez un montant valide.',
  },
};

const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();

export default function parse(element, { document, params }) {
  const french = /\/fr\//.test(params?.originalURL || document.location?.href || '');
  const rows = [];
  const add = (key, value) => {
    if (value === undefined || value === null || value === '') return;
    rows.push([key, value]);
  };
  const form = element.querySelector('form') || element;
  add('title', clean(form.querySelector('h4, h3')?.textContent));
  add('intro', clean(form.querySelector('.form-subheading')?.textContent));
  form.querySelectorAll('.calc-row').forEach((row) => {
    const input = row.querySelector('input[id]');
    const name = input && FIELDS[input.id];
    if (!name) return;
    add(`${name}-label`, clean(row.querySelector('label')?.textContent));
    add(`${name}-hint`, clean(row.querySelector('.calc-row-question > p')?.textContent));
  });
  add('total-label', clean(form.querySelector('.calc-subtotal-row .calc-row-result-label')?.textContent));
  add('calculate', clean(form.querySelector('.submit-calc')?.textContent));

  const results = element.querySelector('.results');
  if (results) {
    add('edit', clean(results.querySelector('.edit-amts')?.textContent));
    const heading = results.querySelector('.results-heading-text');
    if (heading) {
      heading.querySelectorAll('.dynamic-result').forEach((s) => s.replaceWith(document.createTextNode('{{amount}}')));
      let template = clean(heading.textContent);
      if (!template.includes('{{amount}}')) template = `${template} {{amount}}`;
      add('result-template', template);
    }
    add('result-note', clean(results.querySelector('.results-centered-subheading p')?.textContent));
  }
  Object.entries(SCRIPT_COPY[french ? 'fr' : 'en']).forEach(([key, value]) => add(key, value));
  [...element.querySelectorAll('.result-callout')].forEach((callout, i) => {
    const cell = document.createElement('div');
    [...callout.children].forEach((child) => {
      child.removeAttribute('class');
      child.querySelectorAll('[class]').forEach((n) => n.removeAttribute('class'));
      cell.append(child);
    });
    add(`callout-${i + 1}`, cell);
  });

  const block = WebImporter.Blocks.createBlock(document, { name: 'Emergency Fund Calculator', cells: rows });
  element.replaceWith(block);
}
