import applyConfig from '../../scripts/config.js';
import decorateTooltips from '../../utils/tooltips.js';
import { getMetadata } from '../../scripts/aem.js';
import { decorateIcons } from '../../scripts/scripts.js';
import { trackProduct } from '../../scripts/ecommerce-analytics.js';
import {
  createElement, escapeHtml, fragment, safeUrl,
} from '../../utils/dom.js';
import { getProduct } from '../../utils/products.js';
import getPublicConfig from '../../utils/config.js';
import { marketRoot } from '../../utils/locale.js';
import { resolveRefLinks } from '../../utils/footnotes.js';

const RESULT_KEYS = {
  'day-to-day-banking': 'D2D',
  'advantage-banking': 'Adv',
  'signature-no-limit': 'SNL',
  'vip-banking': 'VIP',
};
const TABS = { 'fr-CA': 'fr', 'zh-Hans': 'sc', 'zh-Hant': 'tc' };
const FLOW_STEPS = [
  'monthly_transaction_count',
  'monthly_non_rbc_atm_usage',
  'additional_products_features',
  'value_program_awareness',
  'fee_savings_eligibility',
];
const TEMPLATE = `
<p class="account-selector-intro" data-key="introduction"></p>
<form class="account-selector-form">
  <div class="account-selector-progress" aria-hidden="true"></div>
  <p class="account-selector-step"></p>
  <fieldset>
    <legend>
      <p data-key="q1">How many purchases, withdrawals and bill payments do you make on average each month?</p>
      <p data-key="q1-tip"><strong>Tip:</strong> Exclude <em>Interac</em> e-Transfers, public transit transactions and transfers between RBC accounts — they're free</p>
    </legend>
    <div data-full class="account-selector-slider">
      <input type="range" min="0" max="25" value="0">
      <span>0</span><span>25+</span>
      <input type="number" name="transactions" min="0" max="99" data-limit="25" value="0">
    </div>
    <details data-full class="account-selector-help">
      <summary data-key="q1-help">Help Me Estimate This</summary>
      <p data-key="q1-help-intro">Each month, how often do you:</p>
      <label><span data-key="q1-help-debit">Use your debit card</span> <input type="number" min="0" max="99" value="0" data-sum></label>
      <label><span data-key="q1-help-atm">Use an ATM</span> <input type="number" min="0" max="99" value="0" data-sum></label>
      <label><span data-key="q1-help-bills">Pay bills from your account</span> <input type="number" min="0" max="99" value="0" data-sum></label>
    </details>
    <div data-short class="account-selector-options">
      <label><input type="radio" name="transactions" value="6" required> <span data-key="q1-less">Less Than 12</span></label>
      <label><input type="radio" name="transactions" value="12" required> <span data-key="q1-more">12 or More</span></label>
    </div>
  </fieldset>
  <fieldset>
    <legend><p data-key="q2">How often would you use non-RBC ATMs in Canada each month?</p></legend>
    <input type="number" name="atms" min="0" max="5" value="0">
  </fieldset>
  <fieldset data-full>
    <legend><p data-key="q3">Do you need any of these other products or features?</p></legend>
    <div class="account-selector-options">
      <label><input type="checkbox" name="additional-accounts" value="Yes"> <span data-key="q3-accounts">Additional Chequing Account(s)</span></label>
      <label><input type="checkbox" name="safe-deposit" value="Yes"> <span data-key="q3-safe">Safe Deposit Box</span></label>
      <label><input type="checkbox" name="overdraft" value="Yes"> <span data-key="q3-overdraft">Overdraft Protection*</span></label>
      <label><input type="checkbox" name="credit-card-services" value="Yes"> <span data-key="q3-credit">Credit Card*</span></label>
    </div>
    <p class="account-selector-note" data-key="q3-note">*Note: You would need to apply and be approved for each of these separately.</p>
  </fieldset>
  <fieldset data-full>
    <legend>
      <p data-key="q4">Did you know that you can unlock Avion points and potential savings by enrolling your RBC bank account in the Value Program?</p>
      <p data-key="q4-tip">Find out how much you could earn and save by selecting products you're interested in or already have:</p>
    </legend>
    <div class="account-selector-options">
      <label><input type="checkbox" name="credit-card" value="Yes"> <span data-key="q4-credit">Credit Card</span></label>
      <p class="account-selector-credit-note" data-key="q4-credit-note" hidden>Added from Step 3</p>
      <label><input type="checkbox" name="investments" value="Yes"> <span data-key="q4-investments">Personal Investment</span></label>
      <label><input type="checkbox" name="mortgage" value="Yes"> <span data-key="q4-mortgage">Residential Mortgage</span></label>
      <label><input type="checkbox" name="business" value="Yes"> <span data-key="q4-business">Small Business Account</span></label>
    </div>
    <p class="account-selector-note" data-key="q4-note">Note: We only ask this question to show your potential rewards and savings. You would need to enrol your bank account and apply and be approved for these products separately if you don't already have them.</p>
  </fieldset>
  <fieldset data-full>
    <legend><p data-key="q5">Does one of the following apply to you? (If yes, you could save on monthly fees.)</p></legend>
    <div class="account-selector-options">
      <label><input type="radio" name="status" value="student"> <span data-key="q5-student">Full-time student or anyone 24 and younger</span></label>
      <label><input type="radio" name="status" value="senior"> <span data-key="q5-senior">Senior (age 65+)</span></label>
      <label><input type="radio" name="status" value="indigenous"> <span data-key="q5-indigenous">Indigenous peoples</span></label>
      <label><input type="radio" name="status" value="newcomer"> <span data-key="q5-newcomer">Newcomer to Canada</span></label>
      <label><input type="radio" name="status" value="rdsp"> <span data-key="q5-rdsp">RDSP beneficiaries</span></label>
      <label><input type="radio" name="status" value="none"> <span data-key="q5-none">None apply to me</span></label>
    </div>
  </fieldset>
  <div class="account-selector-nav">
    <button type="button" class="account-selector-back" data-key="back">Back</button>
    <button type="submit" class="button accent"></button>
    <span hidden data-key="continue">Continue</span>
    <span hidden data-key="finish">See the Recommended Account</span>
    <span hidden data-key="finish-short">Continue at Account Selector Tool</span>
    <span hidden data-key="minus">Minus one</span>
    <span hidden data-key="plus">Plus one</span>
    <span hidden data-key="step-of">of</span>
    <span hidden data-key="range-label">Transactions per month, 0 to 25 or more</span>
    <span hidden data-key="transactions-label">Transactions per month</span>
    <span hidden data-key="atms-label">Non-RBC ATM uses per month</span>
  </div>
</form>
<p class="account-selector-error" role="alert" hidden data-key="service-error">We couldn't calculate your recommendation. Please try again. Your answers have been kept.</p>
<div class="account-selector-results" hidden>
  <div class="account-selector-toolbar">
    <button type="button" class="button secondary" data-key="edit">Edit Details</button>
    <button type="button" class="button secondary" data-action="retry" hidden data-key="retry">Try Again</button>
  </div>
  <h2><span data-key="result">Based on your selections, we recommend</span> <span class="account-selector-recommended-name"></span></h2>
  <span hidden data-key="badge">Recommended Account</span>
  <span hidden data-key="open-this-account">Open This Account</span>
  <ul class="account-selector-cards"></ul>
  <div class="account-selector-comparison" hidden></div>
  <section class="account-selector-vantage" id="account-selector-savings">
    <h3 data-key="result-vantage">RBC Vantage</h3>
    <h4 data-key="result-vantage-headline">Powerful benefits with any RBC bank account.</h4>
    <p data-key="result-vantage-copy">Enrol your account in the Value Program to unlock potential savings and earn Avion points.</p>
    <div class="account-selector-benefits" data-key="result-benefits"></div>
  </section>
  <span hidden data-key="result-disclaimers">View Legal Disclaimers</span>
  <span hidden data-key="result-original-fee">Original fee</span>
  <span hidden data-key="result-updated-fee">Updated fee</span>
  <span hidden data-key="result-why">Why This Account May be Right for You</span>
  <span hidden data-key="result-compare"></span>
  <span hidden data-key="result-monthly"></span>
  <span hidden data-key="result-value-prompt"></span>
  <span hidden data-key="result-selected">Selected Account</span>
  <span hidden data-key="result-extra-fees">Based on your proposed usage, additional fees may apply.</span>
  <span hidden data-key="apply">Update</span>
  <span hidden data-key="cancel">Cancel</span>
  <span hidden data-key="close">Close</span>
  <span hidden data-key="loading">Page loading, please wait</span>
  <span hidden data-key="choose-two">Choose 2 accounts to compare:</span>
  <span hidden data-key="value-heading">Unlock Avion points <a href="#tooltip-find-avion-points">?</a> and potential savings by enrolling your RBC bank account in the Value Program <a href="#tooltip-find-value-program">?</a></span>
  <span hidden data-key="value-copy">You can earn points even faster if you have an account and <strong>2 or more eligible products</strong> with us</span>
  <span hidden data-key="value-points">1 point per {{spend}} spent on debit</span>
  <span hidden data-key="value-fee">Monthly Fee</span>
  <span hidden data-key="value-rebate-product">after Value Program Rebate</span>
  <span hidden data-key="value-rebate-senior">after Seniors Rebate</span>
  <span hidden data-key="value-rebate-student">for students</span>
  <span hidden data-key="value-rebate-newcomer">for Newcomers (for first 12 months)</span>
  <span hidden data-key="value-apply">Apply Products To Results</span>
  <span hidden data-key="value-note">Note: We only ask this question to show your rewards and potential savings. You would need to enrol your bank account and apply and be approved for these products separately if you don't already have them.</span>
  <span hidden data-key="result-point-intro">Enrol your account in the Value Program and</span>
  <span hidden data-key="result-point-rate">Earn 1 Avion point per</span>
  <span hidden data-key="result-point-spend">spent on debit</span>
  <span hidden data-key="compare-title">Chequing Accounts</span>
  <span hidden data-key="compare-points">PLUS earn up to {{points}} Avion points per month</span>
  <span hidden data-key="compare-rebate-none">monthly fee</span>
  <span hidden data-key="compare-rebate-product">monthly fee with Value Program Rebate</span>
  <span hidden data-key="compare-rebate-senior">monthly fee with Seniors Rebate</span>
  <span hidden data-key="compare-rebate-student">monthly fee with student pricing</span>
  <span hidden data-key="compare-rebate-newcomer">monthly fee for Newcomers (for 12 months)</span>
  <span hidden data-key="compare-rebate-indigenous">monthly fee for Indigenous Peoples</span>
  <span hidden data-key="compare-rebate-rdsp">monthly fee for RDSP beneficiaries</span>
  <span hidden data-key="compare-details">Account Details</span>
  <span hidden data-key="compare-close">Close Account Comparison</span>
  <span hidden data-key="compare-remove">Close {{name}}</span>
</div>
`;

const FIELDS = {
  'credit-card': 'creditCardFee',
  'safe-deposit': 'safeDepositBox',
  'additional-accounts': 'additionalAccounts',
  overdraft: 'overdraftProtection',
  investments: 'investments',
  mortgage: 'mortgages',
  business: 'smallBusiness',
  student: 'isStudent',
  senior: 'isSenior',
  indigenous: 'isIndigenous',
  newcomer: 'isNewcomer',
  rdsp: 'isRDSP',
};
const FEE_SAVINGS_VALUES = {
  student: 'student_or_under_25',
  senior: 'senior_65_plus',
  indigenous: 'indigenous',
  newcomer: 'newcomer_to_canada',
  rdsp: 'rdsp_beneficiary',
  none: 'none',
};

function answers(form) {
  const data = Object.fromEntries(Object.values(FIELDS).map((f) => [f, 'No']));
  data.numDebits = Number(form.elements.transactions.value || 0);
  data.numInterac = Number(form.elements.atms.value || 0);
  data.creditCardSpending = 0;
  form.querySelectorAll('input:checked').forEach((input) => {
    const field = FIELDS[input.type === 'radio' ? input.value : input.name];
    if (field) data[field] = 'Yes';
  });
  return data;
}

// the CGI answers with an account name in either language; cards are matched by slug
const SLUGS = [
  [/vip/i, 'vip-banking'],
  [/signature|sans limite/i, 'signature-no-limit'],
  [/day to day|courant/i, 'day-to-day-banking'],
  [/advantage|avantage/i, 'advantage-banking'],
];
export const slugFor = (name) => SLUGS.find(([re]) => re.test(name))?.[1];

function pushSelectorEvent(payload) {
  const event = { event: payload.event, ...payload };
  if (window.rbcDataLayerReady) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(event);
  } else {
    window.rbcDataLayerQueue = window.rbcDataLayerQueue || [];
    window.rbcDataLayerQueue.push(event);
  }
}

function trackStepView(step) {
  const cleanUrl = new URL(window.location.href);
  cleanUrl.search = '';
  if (cleanUrl.hash.includes('?')) [cleanUrl.hash] = cleanUrl.hash.split('?');
  pushSelectorEvent({
    event: 'page_view',
    page_location: window.location.href,
    page_title: `account selector tool - ${step.replaceAll('_', ' ')}`,
    page_referrer: document.referrer,
    clean_url: cleanUrl.href,
    step_name: step,
  });
}

function trackToolEvent(event, step, parameters = {}) {
  pushSelectorEvent({
    event,
    tool_name: 'account selector tool',
    step_name: step,
    ...parameters,
  });
}

function trackNavigation(type, step, target, control) {
  trackToolEvent('tool_navigate', step, {
    navigation_type: type,
    target_step_name: target,
    navigation_name: control.textContent.trim() || control.getAttribute('aria-label'),
  });
}

function trackError(step, description, errorType, errorCode) {
  trackToolEvent('tool_error', step, {
    error_description: description,
    error_type: errorType,
    ...(errorCode === undefined ? {} : { error_code: String(errorCode) }),
  });
}

export async function recommend(a) {
  let res;
  try {
    const { accountRecommendationApi } = await getPublicConfig();
    if (typeof accountRecommendationApi !== 'string' || !accountRecommendationApi.trim()) {
      throw new Error('Recommendation service endpoint is missing from public config');
    }
    res = await fetch(accountRecommendationApi, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(a),
      signal: AbortSignal.timeout(30000),
    });
  } catch (error) {
    throw Object.assign(error, { errorType: 'network' });
  }
  if (!res.ok) {
    throw Object.assign(new Error(`Recommendation service returned HTTP ${res.status}`), {
      code: res.status, status: res.status, errorType: 'network',
    });
  }
  const json = await res.json();
  if (![0, '0'].includes(json.result_code)) {
    throw Object.assign(new Error('Recommendation service returned an unsuccessful result'), { code: json.result_code });
  }
  const result = json.result_content;
  const name = result?.recommended;
  const slug = name && slugFor(name);
  if (!slug) throw new Error('Recommendation service returned an unrecognized account');
  Object.values(RESULT_KEYS).forEach((key) => {
    const fields = [
      result.cost?.[key]?.presentationCost,
      result.finalCost?.[key]?.presentationCost,
      result.rebate?.[key]?.amount,
    ];
    if (fields.some((value) => typeof value !== 'number' || !Number.isFinite(value) || value < 0)
        || !['none', 'product', 'senior', 'student', 'newcomer', 'indigenous', 'rdsp'].includes(result.rebate?.[key]?.type)) {
      throw new Error('Recommendation service returned incomplete account fees');
    }
  });
  return { slug, result };
}

// Production names accounts without the product index's trailing "account".
function displayName(product) {
  return product.name.replace(/\s+account$/i, '');
}

function formatFee(amount) {
  const locale = document.documentElement.lang || 'en-CA';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'CAD',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function resultValues(product, result, data) {
  const key = RESULT_KEYS[product.slug];
  const debitOverage = key === 'D2D' ? Math.max(0, data.numDebits - 12) * 1.25 : 0;
  let atmCount = 0;
  if (key === 'D2D') atmCount = data.numInterac;
  if (key === 'SNL') atmCount = Math.max(0, data.numInterac - 3);
  const categories = ['creditCardFee', 'investments', 'mortgages', 'smallBusiness']
    .filter((field) => data[field] === 'Yes').length;
  const tier = Math.min(Math.max(categories - 1, 0), 2);
  const base = result.cost[key].presentationCost - debitOverage - atmCount * 2;
  const rebate = result.rebate[key];
  return {
    key,
    base,
    monthly: Math.max(0, base - rebate.amount),
    rebate,
    conditions: {
      hasCreditCard: data.creditCardFee === 'Yes',
      hasAdditionalAccounts: data.additionalAccounts === 'Yes',
      isStudent: data.isStudent === 'Yes',
      notStudent: data.isStudent !== 'Yes',
      isNewcomer: data.isNewcomer === 'Yes',
      notNewcomer: data.isNewcomer !== 'Yes',
      hasProductRebate: rebate.type === 'product',
      hasSeniorRebate: rebate.type === 'senior',
      hasStudentRebate: rebate.type === 'student',
      hasNewcomerRebate: rebate.type === 'newcomer',
      hasRebate: rebate.type !== 'none',
      noRebate: rebate.type === 'none',
      hasAdditionalFees: debitOverage + atmCount > 0,
      hasNonRbcAtmOverage: atmCount > 0,
      hasTransactionOverage: debitOverage > 0,
      [`hasNonRbcAtmOverage${key}`]: atmCount > 0,
      [`hasAdditionalFees${key}`]: debitOverage + atmCount > 0,
    },
    tokens: {
      'base-fee': formatFee(base),
      'rebate-base': rebate.type === 'none' ? '' : formatFee(base),
      'before-savings': formatFee(result.cost[key].presentationCost),
      'after-savings': formatFee(result.finalCost[key].presentationCost),
      'debit-overage': formatFee(debitOverage),
      'atm-count': String(atmCount),
      'atm-overage': formatFee(atmCount * 2),
      'point-spend': String([10, 5, 3][tier]),
      'points-cap': String([150, 300, 500][tier]),
    },
  };
}

function conditionMatcher(conditions) {
  return (list) => list.trim().split(/\s+/).every((condition) => {
    if (!(condition in conditions)) throw new Error(`Unknown selector condition: ${condition}`);
    return conditions[condition];
  });
}

function applyWhen(root, matches) {
  root.querySelectorAll('p').forEach((paragraph) => {
    const condition = paragraph.textContent.match(/\{\{when:([\w\s]+)\}\}/);
    if (!condition) return;
    if (matches(condition[1])) paragraph.innerHTML = paragraph.innerHTML.replace(condition[0], '');
    else paragraph.remove();
  });
}

function applyTokens(root, tokens) {
  root.innerHTML = root.innerHTML.replace(/\{\{([\w-]+)\}\}/g, (match, key) => {
    if (!(key in tokens)) throw new Error(`Unknown selector result token: ${key}`);
    return escapeHtml(tokens[key]);
  });
}

function authoredDetails(template, values) {
  if (!template) throw new Error(`Selector result-${values.key.toLowerCase()} content is missing`);
  const body = createElement('div', { class: 'account-selector-body' }, fragment(template.innerHTML));
  const matches = conditionMatcher(values.conditions);
  body.querySelectorAll('tr').forEach((row) => {
    if (row.children.length === 3) {
      const condition = row.lastElementChild;
      if (condition.textContent.trim() && !matches(condition.textContent)) row.remove();
      condition.remove();
    }
    const label = row.firstElementChild;
    if (label?.tagName === 'TD') {
      label.replaceWith(createElement('th', { scope: 'row' }, fragment(label.innerHTML)));
    }
  });
  applyWhen(body, matches);
  body.querySelectorAll('a[href="#account-selector-value-program"]').forEach((link) => {
    link.replaceWith(createElement('button', {
      type: 'button', 'data-action': 'value-program',
    }, link.textContent));
  });
  body.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  applyTokens(body, values.tokens);
  return body;
}

const ACCOUNT_COLUMNS = Object.values(RESULT_KEYS);

/**
 * Builds production's two-account comparison table from the authored `result-comparison` rows:
 * label | D2D | Adv | SNL | VIP | optional condition. `{{when:}}` paragraphs are evaluated per
 * column; a label that differs between the two columns is split into one heading per column.
 */
function comparisonTable(template, columns) {
  const body = createElement('div', { class: 'account-selector-compare-body' }, fragment(template.innerHTML));
  const hasD2D = columns.some((values) => values.key === 'D2D');
  const columnMatchers = columns.map((values) => conditionMatcher({
    ...values.conditions, hasD2D, noD2D: !hasD2D,
  }));
  const rowMatches = (list) => columnMatchers.some((matches) => matches(list));
  body.querySelectorAll('table').forEach((table) => {
    const tbody = createElement('tbody');
    [...table.querySelectorAll('tr')].forEach((row) => {
      const cells = [...row.children];
      const condition = cells.length > ACCOUNT_COLUMNS.length + 1 ? cells.pop().textContent : '';
      if (condition.trim() && !rowMatches(condition)) return;
      const [label, ...accountCells] = cells;
      const labels = columns.map((column, index) => {
        const title = createElement('th', { scope: 'colgroup' }, fragment(label?.innerHTML || ''));
        applyWhen(title, columnMatchers[index]);
        applyTokens(title, column.tokens);
        return title;
      });
      if (labels[0].innerHTML === labels[1].innerHTML) {
        if (labels[0].textContent.trim()) {
          labels[0].colSpan = columns.length;
          tbody.append(createElement('tr', {}, labels[0]));
        }
      } else {
        tbody.append(createElement('tr', { class: 'account-selector-compare-split' }, labels));
      }
      const values = columns.map((column, index) => {
        const source = accountCells[ACCOUNT_COLUMNS.indexOf(column.key)];
        const cell = createElement('td', {}, fragment(source?.innerHTML || ''));
        applyWhen(cell, columnMatchers[index]);
        applyTokens(cell, column.tokens);
        return cell;
      });
      if (values.some((cell) => cell.textContent.trim() || cell.querySelector('img, svg, a'))) {
        tbody.append(createElement('tr', { class: 'account-selector-compare-values' }, values));
      }
    });
    table.replaceChildren(tbody);
  });
  body.querySelectorAll('td > p, th > p').forEach((p) => p.classList.add('account-selector-compare-text'));
  body.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  return body;
}

function applyUrlFor(product, values, data) {
  let { applyUrl } = product;
  if (values.key === 'Adv' && data.isStudent === 'Yes' && applyUrl) {
    const url = new URL(applyUrl, window.location.href);
    url.searchParams.set('pid1', '066');
    applyUrl = url.href;
  }
  return applyUrl;
}

function rebateText(values, templates, text) {
  const template = templates[`result-rebate-${values.rebate.type}`];
  return template ? fragment(template.innerHTML) : text('result-monthly');
}

function productCard(product, recommendation, data, templates, text, intro) {
  const values = resultValues(product, recommendation.result, data);
  const isRecommended = product.slug === recommendation.slug;
  const badge = createElement('p', { class: 'account-selector-badge' }, [
    isRecommended ? intro : text('result-selected'),
    createElement('sup', {}, createElement('a', {
      href: '#legal-1', class: 'footnote', 'data-label': '1',
    }, '1')),
    isRecommended ? '…' : '',
  ]);
  const price = createElement('div', { class: 'account-selector-price' });
  if (values.rebate.amount > 0) {
    price.append(createElement('s', { 'aria-label': text('result-original-fee') }, formatFee(values.base)));
  }
  price.append(
    createElement('strong', { 'aria-label': text('result-updated-fee') }, formatFee(values.monthly)),
    createElement('div', { class: 'account-selector-rebate-label' }, rebateText(values, templates, text)),
  );
  // Usage charges belong in the detail table, not the headline monthly account fee.
  if (values.conditions[`hasAdditionalFees${values.key}`]) {
    price.append(createElement('a', { href: '#account-selector-monthly-fee' }, text('result-extra-fees')));
  }
  const head = createElement('div', { class: 'account-selector-head' }, [
    createElement('div', {}, [badge, createElement('h3', {}, displayName(product)), createElement('p', { class: 'account-selector-tagline' }, product.tagline || '')]),
    price,
  ]);
  const spend = formatFee(Number(values.tokens['point-spend']));
  const pointSummary = createElement('p', {}, [
    `${text('result-point-intro')} `,
    createElement('strong', {}, `${text('result-point-rate')} ${spend}`),
    ` ${text('result-point-spend')}`,
  ]);
  const applyUrl = applyUrlFor(product, values, data);
  const details = authoredDetails(templates[`result-${values.key.toLowerCase()}`], values);
  details.querySelectorAll('h4')[2]?.setAttribute('id', 'account-selector-monthly-fee');
  const card = createElement('li', {
    'data-name': product.name,
    'data-slug': product.slug,
  }, [
    createElement('div', { class: 'account-selector-summary' }, [
      head,
      createElement('div', { class: 'account-selector-value-prompt' }, [
        pointSummary,
        createElement('button', { type: 'button', 'data-action': 'value-program' }, text('result-value-prompt')),
      ]),
      createElement('div', { class: 'account-selector-actions' }, [
        applyUrl ? createElement('a', {
          class: 'button accent', href: safeUrl(applyUrl), target: '_blank', rel: 'noopener',
        }, text('open-this-account')) : null,
        createElement('button', { type: 'button', class: 'account-selector-compare', 'data-action': 'compare' }, text('result-compare')),
      ]),
    ]),
    createElement('h3', { class: 'account-selector-why' }, text('result-why')),
    details,
  ]);
  return card;
}

const SLIDER_ONLY = '[data-short], .account-selector-help, fieldset ~ fieldset, legend, .account-selector-progress, .account-selector-step';

// copy sheet: an authored link to a .json replaces the default; tab per page language
async function loadCopy(block) {
  const link = [...block.querySelectorAll('a[href]')]
    .find((a) => new URL(a.href, window.location.href).pathname.endsWith('.json'));
  const path = link ? new URL(link.href, window.location.href).pathname
    : `${marketRoot()}/account-selector.json`;
  [...block.children].find((row) => row.contains(link))?.remove();
  const json = await fetch(path).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const tab = TABS[getMetadata('lang')] || 'data';
  const rows = Array.isArray(json.data) ? json.data : (json[tab] || json.data)?.data || [];
  const filled = rows.filter((r) => r.Key && r.Text);
  return Object.fromEntries(filled.map((r) => [r.Key.trim().toLowerCase(), r.Text]));
}

export default async function decorate(block) {
  const refs = [...block.querySelectorAll('a[href*="/products/"]')].map((a) => a.getAttribute('href'));
  const short = block.classList.contains('short');
  const slider = block.classList.contains('slider');
  const handoff = short || slider;
  let current = 0;
  let currentVirtualStep = FLOW_STEPS[0];
  if (!handoff) {
    trackStepView(currentVirtualStep);
    trackToolEvent('tool_start', currentVirtualStep);
    window.addEventListener('account-selector:restore', () => {
      trackStepView(currentVirtualStep);
    });
  }
  const copy = await loadCopy(block);
  const resultTemplates = Object.fromEntries([...block.children].map((row) => {
    const [key, value] = row.children;
    const template = value?.cloneNode(true);
    // Global decoration may already have initialized authoring cells. Clones need
    // their own tooltip IDs and asynchronous fills, not the original bindings.
    template?.querySelectorAll('button[data-tooltip-key]').forEach((button) => {
      button.replaceWith(createElement(
        'a',
        { href: `#tooltip-${button.dataset.tooltipKey}` },
        button.classList.contains('tooltip-icon') ? '?' : button.textContent,
      ));
    });
    template?.querySelectorAll('[role="tooltip"][popover]').forEach((popover) => popover.remove());
    return [key?.textContent.trim().toLowerCase(), template];
  }));
  const config = applyConfig(block, TEMPLATE);
  // block rows win over the sheet
  block.querySelectorAll('[data-key]').forEach((el) => {
    // copy[el.dataset.key] is authored HTML from the AEM sheet — same trust as page copy.
    // If the sheet authoring pipeline changes to accept untrusted input,
    // sanitize here with DOMPurify.
    if (!(el.dataset.key in config) && copy[el.dataset.key]) el.innerHTML = copy[el.dataset.key];
  });
  // Production's results sidebar drops the step-3 footnote marks.
  block.querySelectorAll('[data-key^="q3-"]').forEach((option) => {
    const mark = [...option.childNodes].find((node) => node.nodeType === Node.TEXT_NODE
      && node.textContent.trimEnd().endsWith('*'));
    if (!mark) return;
    mark.textContent = mark.textContent.trimEnd().slice(0, -1);
    mark.after(createElement('span', { class: 'account-selector-step-mark' }, '*'));
  });
  decorateTooltips(block);
  let removed = short ? '[data-full]' : '[data-short]';
  if (slider) removed = SLIDER_ONLY;
  block.querySelectorAll(removed).forEach((el) => el.remove());
  const form = block.querySelector('form');
  form.noValidate = true;
  form.querySelectorAll('[name=status]').forEach((input) => { input.required = true; });
  const steps = [...form.querySelectorAll('fieldset')];
  const progress = form.querySelector('.account-selector-progress');
  progress?.append(...steps.map(() => createElement('i')));
  const stepLabel = form.querySelector('.account-selector-step');
  const back = form.querySelector('.account-selector-back');
  const next = form.querySelector('[type=submit]');
  if (slider) next.className = 'button primary';
  const label = (key) => form.querySelector(`[data-key="${key}"]`).textContent;
  form.querySelector('input[type=range]')?.setAttribute('aria-label', label('range-label'));
  form.querySelector('input[type=number][name=transactions]')?.setAttribute('aria-label', label('transactions-label'));
  form.querySelector('input[name=atms]')?.setAttribute('aria-label', label('atms-label'));
  const results = block.querySelector('.account-selector-results');
  const cards = results.querySelector('.account-selector-cards');
  const heading = results.querySelector('h2');
  const errorMessage = block.querySelector('.account-selector-error');
  const retry = results.querySelector('[data-action=retry]');
  const comparison = results.querySelector('.account-selector-comparison');
  const edit = results.querySelector('[data-key=edit]');
  const text = (key) => block.querySelector(`[data-key="${key}"]`)?.textContent || '';
  const loader = createElement('div', {
    class: 'account-selector-loader', role: 'img', 'aria-label': text('loading'), hidden: '',
  });
  loader.innerHTML = '<svg class="account-selector-spinner" viewBox="25 25 50 50" aria-hidden="true"><circle cx="50" cy="50" r="20"/></svg>'
    + '<span class="icon icon-rbc-shield"></span>';
  decorateIcons(loader);
  block.append(loader);
  const setBusy = (busy) => {
    results.setAttribute('aria-busy', String(busy));
    loader.hidden = !busy;
  };
  const products = !handoff && refs.length ? await Promise.all(refs.map(getProduct)) : [];
  const listTitle = heading.firstElementChild.textContent.trim();
  heading.firstElementChild.append(createElement('sup', {}, createElement('a', {
    href: '#legal-1',
    class: 'footnote',
    'data-label': '1',
    'aria-label': `${text('result-disclaimers')} 1`,
  }, '1')));
  const benefits = results.querySelector('.account-selector-benefits');
  const benefitRows = [...benefits.querySelectorAll('tr')];
  if (benefitRows.length) {
    benefits.replaceChildren(...benefitRows.map((row) => {
      const icon = row.children[0]?.querySelector('.icon, picture, img');
      icon?.remove();
      return createElement('div', {}, [
        icon || '',
        createElement('h5', {}, row.children[0]?.textContent.trim() || ''),
        createElement('div', {}, fragment(row.children[1]?.innerHTML || '')),
      ]);
    }));
    decorateIcons(benefits);
  }
  [...benefits.children].forEach((child) => child.classList.add('account-selector-benefit'));
  const creditServices = form.querySelector('[name="credit-card-services"]');
  const creditRewards = form.querySelector('[name="credit-card"]');
  const creditNote = form.querySelector('[data-key="q4-credit-note"]');
  // Production links both credit card options; choosing it in step 3 locks step 4's copy.
  const setCredit = (checked, fromServices) => {
    if (!creditRewards) return;
    creditRewards.checked = checked;
    if (creditServices) creditServices.checked = checked;
    if (fromServices || !checked) creditRewards.disabled = fromServices && checked;
    if (creditNote) creditNote.hidden = !creditRewards.disabled;
  };
  creditServices?.addEventListener('change', () => setCredit(creditServices.checked, true));
  creditRewards?.addEventListener('change', () => setCredit(creditRewards.checked, false));
  let recommendation;
  let resultData;
  let selectedSlug;
  let comparedSlugs = [];
  let requestVersion = 0;
  let timer;
  let editing = false;
  let editDialog;
  let applyEdits;
  let retryCompletion = false;
  const reportFailure = (error, complete = false) => {
    retryCompletion = complete;
    // eslint-disable-next-line no-console
    console.warn('Account selector recommendation failed.', error);
    trackError(
      currentVirtualStep,
      error.message,
      error.errorType || 'application',
      error.status,
    );
    errorMessage.hidden = false;
    retry.before(edit);
    cards.hidden = true;
    comparison.hidden = true;
    retry.hidden = !block.classList.contains('is-results');
  };
  const availableProducts = () => products.filter((product) => product
    && !(product.slug === 'day-to-day-banking'
      && (resultData.isStudent === 'Yes' || resultData.isNewcomer === 'Yes')));
  const render = async () => {
    const product = products.find((item) => item?.slug === selectedSlug);
    if (!product) throw new Error('Recommended account product reference is missing');
    const card = productCard(product, recommendation, resultData, resultTemplates, text, listTitle);
    card.querySelector('.account-selector-actions').append(edit);
    [card, benefits].forEach((root) => root.querySelectorAll('a[href^="#legal-"]').forEach((link) => {
      link.classList.add('footnote');
      link.dataset.label = link.getAttribute('href').slice('#legal-'.length);
    }));
    cards.replaceChildren(card);
    heading.lastElementChild.textContent = displayName(product);
    decorateTooltips(cards);
    await resolveRefLinks(cards);
    trackProduct(card, product, {
      list: cards,
      listTarget: card.querySelector('.account-selector-head'),
      listTitle,
      index: 0,
    });
    comparison.replaceChildren();
    const compared = availableProducts()
      .filter((item) => comparedSlugs.includes(item.slug))
      .sort((a, b) => ACCOUNT_COLUMNS.indexOf(RESULT_KEYS[a.slug])
        - ACCOUNT_COLUMNS.indexOf(RESULT_KEYS[b.slug]));
    const comparing = compared.length === 2;
    comparison.hidden = !comparing;
    results.classList.toggle('is-comparing', comparing);
    if (!comparing) return;
    const columns = compared.map((item) => resultValues(item, recommendation.result, resultData));
    const closeComparison = async (slug) => {
      comparedSlugs = [];
      selectedSlug = slug;
      try {
        await render();
        const title = cards.querySelector('h3');
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
        block.scrollIntoView({ behavior: 'smooth' });
      } catch (error) {
        reportFailure(error);
      }
    };
    const panel = createElement('div', { class: 'account-selector-compare-cards', tabindex: '-1' }, compared
      .map((item, index) => {
        const values = columns[index];
        const remove = createElement('button', {
          type: 'button',
          class: 'account-selector-compare-remove',
          'aria-label': text('compare-remove').replace('{{name}}', displayName(item)),
        });
        remove.addEventListener('click', () => closeComparison(compared[1 - index].slug));
        const price = createElement('div', { class: 'account-selector-price' });
        if (values.rebate.amount > 0) {
          price.append(createElement('s', { 'aria-label': text('result-original-fee') }, formatFee(values.base)));
        }
        price.append(
          createElement('strong', { 'aria-label': text('result-updated-fee') }, formatFee(values.monthly)),
          createElement('div', { class: 'account-selector-rebate-label' }, rebateText(values, resultTemplates, text)),
        );
        if (values.conditions.hasAdditionalFees) {
          price.append(createElement('a', { href: '#account-selector-compare-fees' }, text('result-extra-fees')));
        }
        return createElement('section', { 'data-slug': item.slug }, [
          item.slug === recommendation.slug
            ? createElement('span', { class: 'account-selector-compare-tag' }, text('badge')) : '',
          createElement('h3', {}, displayName(item)),
          price,
          remove,
        ]);
      }));
    const parts = [panel, createElement('h3', { class: 'account-selector-compare-title' }, text('compare-details'))];
    const template = resultTemplates['result-comparison'];
    const table = template ? comparisonTable(template, columns) : createElement('div', { class: 'account-selector-compare-body' });
    table.querySelectorAll('h4')[1]?.setAttribute('id', 'account-selector-compare-fees');
    table.append(createElement('div', { class: 'account-selector-compare-open' }, compared.map((item, index) => {
      const applyUrl = applyUrlFor(item, columns[index], resultData);
      return applyUrl ? createElement('a', {
        class: 'button accent', href: safeUrl(applyUrl), target: '_blank', rel: 'noopener',
      }, text('open-this-account')) : createElement('span');
    })));
    const close = createElement('button', { type: 'button', class: 'account-selector-compare-close' }, text('compare-close'));
    close.addEventListener('click', () => closeComparison(recommendation.slug));
    parts.push(table, close, edit);
    comparison.append(...parts);
    comparison.querySelectorAll('a[href^="#legal-"]').forEach((link) => {
      link.classList.add('footnote');
      link.dataset.label = link.getAttribute('href').slice('#legal-'.length);
    });
    decorateTooltips(comparison);
    await resolveRefLinks(comparison);
  };
  const refresh = async (complete = false) => {
    retryCompletion = complete;
    requestVersion += 1;
    const version = requestVersion;
    const data = answers(form);
    next.disabled = true;
    errorMessage.hidden = true;
    retry.hidden = true;
    setBusy(true);
    try {
      Object.values(RESULT_KEYS).forEach((key) => {
        if (!resultTemplates[`result-${key.toLowerCase()}`]?.querySelector('table')) {
          throw new Error(`Selector result-${key.toLowerCase()} content is missing`);
        }
      });
      const response = await recommend(data);
      if (version !== requestVersion) return;
      recommendation = response;
      resultData = data;
      selectedSlug = response.slug;
      await render();
      if (version !== requestVersion) return;
      const firstResult = !block.classList.contains('is-results');
      block.classList.add('is-results');
      // The results sidebar has no step-3 credit card option, so step 4's must stay editable.
      if (creditRewards) creditRewards.disabled = false;
      if (creditNote) creditNote.hidden = true;
      results.hidden = false;
      steps.forEach((step) => { step.hidden = false; });
      if (firstResult || complete) {
        currentVirtualStep = 'recommended_product';
        trackStepView(currentVirtualStep);
        trackToolEvent('tool_complete', currentVirtualStep);
      }
      if (firstResult) {
        const title = cards.querySelector('h3');
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
        block.scrollIntoView({ behavior: 'smooth' });
      }
      cards.hidden = false;
    } catch (error) {
      if (version !== requestVersion) return;
      reportFailure(error, complete);
    } finally {
      if (version === requestVersion) {
        next.disabled = false;
        setBusy(false);
      }
    }
  };
  const openDialog = (title, content, onClose = () => {}) => {
    const close = createElement('button', {
      type: 'button', class: 'account-selector-close', 'aria-label': text('close'),
    });
    const modal = createElement('dialog', { class: 'account-selector-dialog', 'aria-label': title }, [
      close,
      createElement('h2', {}, title),
      content,
    ]);
    close.addEventListener('click', () => modal.close());
    modal.addEventListener('close', () => { onClose(); modal.remove(); }, { once: true });
    block.append(modal);
    modal.showModal();
    return modal;
  };
  const valueProgram = () => {
    const inputs = ['credit-card', 'investments', 'mortgage', 'business'];
    const choices = createElement('div', { class: 'account-selector-options' }, inputs.map((name) => {
      const input = form.querySelector(`[name="${name}"]`);
      return createElement('label', {}, [
        createElement('input', { type: 'checkbox', name, ...(input.checked ? { checked: '' } : {}) }),
        input.closest('label').textContent.trim(),
      ]);
    }));
    const points = createElement('b', { class: 'account-selector-value-amount' });
    const base = createElement('s', { class: 'account-selector-value-base', 'aria-label': text('result-original-fee') });
    const fee = createElement('b', { class: 'account-selector-value-amount' });
    const dagger = createElement('sup', {}, '†');
    const rebateLabel = createElement('span');
    const extraFees = createElement('p', { class: 'account-selector-value-fees' }, [
      createElement('sup', {}, '†'), ` ${text('result-extra-fees')}`,
    ]);
    const [pointsBefore, pointsAfter = ''] = text('value-points').split('{{spend}}');
    const [noteLabel, ...noteRest] = text('value-note').split(/(?<=^[^:]{1,20}:)\s/);
    // Template copy was tooltip-decorated at load; restore links so the modal gets new popovers.
    const content = (key) => {
      const source = block.querySelector(`[data-key="${key}"]`)?.cloneNode(true);
      if (!source) return [];
      source.querySelectorAll('.tooltip').forEach((tip) => tip.remove());
      source.querySelectorAll('.tooltip-trigger').forEach((trigger) => {
        const tip = trigger.classList.contains('tooltip-icon') ? '?' : trigger.textContent;
        trigger.replaceWith(createElement('a', { href: `#tooltip-${trigger.dataset.tooltipKey}` }, tip));
      });
      return [...source.childNodes];
    };
    const calculator = createElement('form', {}, [
      createElement('p', {}, content('value-copy')),
      createElement('p', {}, text('q4-tip')),
      createElement('div', { class: 'account-selector-value-grid' }, [
        choices,
        createElement('div', { class: 'account-selector-value-cards' }, [
          createElement('div', { class: 'account-selector-value-card' }, [
            createElement('span', { class: 'icon icon-diamond' }),
            createElement('p', { class: 'account-selector-value-text' }, [createElement('span', {}, pointsBefore.trim()), points, createElement('span', {}, pointsAfter.trim())]),
          ]),
          createElement('div', { class: 'account-selector-value-card' }, [
            createElement('span', { class: 'icon icon-coin' }),
            createElement('p', { class: 'account-selector-value-text' }, [createElement('span', {}, text('value-fee')), base, fee, rebateLabel]),
          ]),
        ]),
      ]),
      createElement('div', { class: 'account-selector-dialog-actions' }, [
        createElement('button', { type: 'submit', class: 'button primary' }, text('value-apply')),
      ]),
      extraFees,
      createElement('p', { class: 'account-selector-value-note' }, noteRest.length
        ? [createElement('strong', {}, noteLabel), ` ${noteRest.join(' ')}`]
        : noteLabel),
    ]);
    const title = content('value-heading');
    const ariaTitle = title.map((node) => (node.nodeName === 'A' ? '' : node.textContent)).join('');
    const modal = openDialog(ariaTitle.replace(/\s+/g, ' ').trim(), calculator);
    modal.classList.add('account-selector-value');
    modal.querySelector('h2').replaceChildren(...title);
    decorateTooltips(modal);
    decorateIcons(modal);
    const proposed = () => {
      const data = { ...resultData };
      inputs.forEach((name) => {
        data[FIELDS[name]] = calculator.elements[name].checked ? 'Yes' : 'No';
      });
      return data;
    };
    const show = (data, response) => {
      const product = products.find((item) => item?.slug === response.slug);
      if (!product) return;
      const values = resultValues(product, response.result, data);
      const hasRebate = values.rebate.type !== 'none';
      const hasFees = values.conditions[`hasAdditionalFees${values.key}`];
      points.textContent = `$${values.tokens['point-spend']}`;
      base.textContent = formatFee(values.base);
      base.hidden = !hasRebate;
      fee.textContent = formatFee(values.monthly);
      rebateLabel.textContent = hasRebate ? text(`value-rebate-${values.rebate.type}`) : '';
      rebateLabel.hidden = !hasRebate;
      (hasRebate ? rebateLabel : fee).append(dagger);
      dagger.hidden = !hasFees;
      extraFees.hidden = !hasFees;
    };
    show(resultData, recommendation);
    let version = 0;
    calculator.addEventListener('change', async () => {
      version += 1;
      const mine = version;
      const data = proposed();
      try {
        const response = await recommend(data);
        if (mine === version && modal.open) show(data, response);
      } catch (error) {
        if (mine !== version) return;
        modal.close();
        reportFailure(error);
      }
    });
    calculator.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = proposed();
      modal.close();
      if (inputs.every((name) => data[FIELDS[name]] === resultData[FIELDS[name]])) return;
      inputs.forEach((name) => {
        if (name === 'credit-card') setCredit(calculator.elements[name].checked, false);
        else form.querySelector(`[name="${name}"]`).checked = calculator.elements[name].checked;
      });
      refresh(true);
    });
  };
  const compareAccounts = () => {
    const choices = createElement('div', { class: 'account-selector-accounts' }, availableProducts().map((product) => {
      const values = resultValues(product, recommendation.result, resultData);
      const input = createElement('input', {
        type: 'checkbox', name: product.slug, ...(product.slug === recommendation.slug ? { checked: '' } : {}),
      });
      const [before, after = ''] = text('compare-points').split('{{points}}');
      return createElement('label', {
        class: product.slug === recommendation.slug ? 'is-recommended' : '',
      }, [
        product.slug === recommendation.slug ? createElement('span', { class: 'account-selector-tag' }, text('badge')) : '',
        input,
        createElement('span', {}, [
          createElement('strong', {}, displayName(product)),
          createElement('span', {}, [
            values.rebate.amount > 0 ? createElement('s', { 'aria-label': text('result-original-fee') }, formatFee(values.base)) : '',
            createElement('b', {}, formatFee(values.monthly)),
            createElement('em', {}, text(`compare-rebate-${values.rebate.type}`) || text('result-monthly')),
          ]),
          values.conditions[`hasAdditionalFees${values.key}`] ? createElement('small', {}, text('result-extra-fees')) : '',
          createElement('small', {}, [before, createElement('b', {}, values.tokens['points-cap']), after]),
        ]),
      ]);
    }));
    const [lead, count = '', rest = ''] = text('choose-two').split(/(\d+\s+\S+)/);
    const cancel = createElement('button', { type: 'button', class: 'button secondary' }, text('cancel'));
    const update = createElement('button', { type: 'submit', class: 'button primary' }, text('apply'));
    const selection = createElement('form', {}, [
      createElement('p', {}, [lead, createElement('strong', {}, count), rest]),
      choices,
      createElement('div', { class: 'account-selector-dialog-actions' }, [cancel, update]),
    ]);
    const modal = openDialog(text('compare-title'), selection);
    cancel.addEventListener('click', () => modal.close());
    const sync = () => {
      const checked = [...choices.querySelectorAll('input:checked')];
      update.disabled = checked.length !== 2;
      choices.querySelectorAll('input').forEach((input) => { input.disabled = checked.length === 2 && !input.checked; });
    };
    sync();
    selection.addEventListener('change', sync);
    selection.addEventListener('submit', (event) => {
      event.preventDefault();
      const checked = [...choices.querySelectorAll('input:checked')];
      if (checked.length !== 2) return;
      comparedSlugs = checked.map((input) => input.name);
      modal.close();
      render().then(() => {
        comparison.querySelector('.account-selector-compare-cards')?.focus({ preventScroll: true });
        block.scrollIntoView({ behavior: 'smooth' });
      }).catch(reportFailure);
    });
  };

  const prefill = new URLSearchParams(window.location.search);
  form.querySelectorAll('input[type=number]').forEach((input) => {
    const min = Number(input.min) || 0;
    // data-limit caps typed values below max, which the estimator sum may still reach.
    const limit = Number(input.dataset.limit || input.max) || Infinity;
    const clamp = () => {
      if (input.value === '' || Number.isNaN(Number(input.value))) return;
      const value = Math.min(Math.max(Math.trunc(Number(input.value)), min), limit);
      if (String(value) !== input.value) input.value = value;
    };
    if (prefill.has(input.name)) {
      input.value = prefill.get(input.name);
      clamp();
    }
    input.addEventListener('input', clamp);
    const stepper = createElement('div', { class: 'account-selector-stepper' });
    input.replaceWith(stepper);
    [-1, 1].forEach((step) => {
      const button = createElement('button', {
        type: 'button',
        class: step < 0 ? 'account-selector-minus' : 'account-selector-plus',
      });
      button.setAttribute('aria-label', step < 0 ? label('minus') : label('plus'));
      button.addEventListener('click', () => {
        input.value = Math.min(Math.max(Number(input.value || 0) + step, min), limit);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      stepper.append(button);
    });
    stepper.insertBefore(input, stepper.lastElementChild);
  });
  const range = form.querySelector('input[type=range]');
  const { transactions } = form.elements;
  if (range) {
    range.value = transactions.value;
    range.addEventListener('input', () => { transactions.value = range.value; });
    transactions.addEventListener('input', () => { range.value = Math.min(transactions.value, 25); });
    form.querySelectorAll('[data-sum]').forEach((input) => input.addEventListener('input', () => {
      transactions.value = Math.min(99, [...form.querySelectorAll('[data-sum]')].reduce((sum, i) => sum + Number(i.value || 0), 0));
      range.value = Math.min(transactions.value, 25);
    }));
  }

  const show = (i, track = true) => {
    current = i;
    steps.forEach((s, n) => { s.hidden = n !== i; });
    progress?.querySelectorAll('i').forEach((seg, n) => seg.classList.toggle('active', n <= i));
    if (stepLabel) stepLabel.textContent = `${i + 1} ${label('step-of')} ${steps.length}`;
    back.hidden = i === 0;
    const last = i === steps.length - 1;
    let finish = short ? 'finish-short' : 'finish';
    if (slider) finish = 'continue';
    next.textContent = label(last ? finish : 'continue');
    next.disabled = (short || (!handoff && last)) && !steps[i].querySelector('input:checked, input[type=number]');
    if (!handoff && track) {
      currentVirtualStep = FLOW_STEPS[i];
      trackStepView(currentVirtualStep);
      trackToolEvent('tool_progress', currentVirtualStep);
    }
  };
  form.addEventListener('change', () => {
    next.disabled = false;
    if (editing) next.textContent = text('apply');
  });
  form.addEventListener('input', () => {
    if (handoff || editing || !block.classList.contains('is-results')) return;
    // Invalidate in-flight responses immediately, including during the debounce window.
    requestVersion += 1;
    clearTimeout(timer);
    setBusy(true);
    timer = setTimeout(() => {
      if (form.checkValidity()) refresh();
      else {
        errorMessage.hidden = false;
        cards.hidden = true;
        comparison.hidden = true;
        setBusy(false);
        form.reportValidity();
      }
    }, 250);
  });
  back.addEventListener('click', () => {
    if (!handoff) trackNavigation('back', currentVirtualStep, FLOW_STEPS[current - 1], back);
    show(current - 1);
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const inputs = editing
      ? [...form.querySelectorAll('input')] : [...steps[current].querySelectorAll('input')];
    const invalid = inputs.find((input) => !input.checkValidity());
    if (invalid) {
      invalid.reportValidity();
      if (!handoff) trackError(currentVirtualStep, invalid.validationMessage, 'field');
      return;
    }
    if (editing) {
      applyEdits();
      editDialog.close();
      await refresh(true);
      return;
    }
    if (current < steps.length - 1) {
      if (!handoff) trackNavigation('continue', currentVirtualStep, FLOW_STEPS[current + 1], next);
      show(current + 1);
      return;
    }
    if (handoff) {
      const resolved = new URL(config.handoff || '/', window.location.href);
      // Reject off-origin handoff URLs to prevent open redirect via external sheet data.
      const url = resolved.origin === window.location.origin ? resolved : new URL('/', window.location.href);
      new URLSearchParams(new FormData(form)).forEach((v, k) => url.searchParams.set(k, v));
      window.location.assign(url);
      return;
    }
    if (next.disabled) return;
    trackNavigation('continue', currentVirtualStep, 'recommended_product', next);
    trackToolEvent('recommendation_request', 'recommended_product', {
      fee_savings_eligibility: FEE_SAVINGS_VALUES[form.querySelector('[name="status"]:checked')?.value],
    });
    await refresh(true);
  });
  edit.addEventListener('click', () => {
    if (results.getAttribute('aria-busy') === 'true') return;
    const saved = [...form.querySelectorAll('input')].map((input) => ({
      input, value: input.value, checked: input.checked, disabled: input.disabled,
    }));
    let applied = false;
    editing = true;
    next.textContent = text('apply');
    applyEdits = () => { applied = true; };
    editDialog = openDialog(text('edit'), form, () => {
      if (!applied) {
        saved.forEach(({
          input, value, checked, disabled,
        }) => {
          input.value = value;
          input.checked = checked;
          input.disabled = disabled;
        });
        if (creditNote && creditRewards) creditNote.hidden = !creditRewards.disabled;
      }
      editing = false;
      block.insertBefore(form, errorMessage);
    });
  });
  retry.addEventListener('click', () => refresh(retryCompletion));
  results.addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'value-program') valueProgram();
    if (action === 'compare') compareAccounts();
  });
  show(0, false);
}
