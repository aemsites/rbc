import decorate, { slugFor, recommend, resultValues } from '../../../blocks/account-selector/account-selector.js';
import applyConfig from '../../../scripts/config.js';
import { getProduct } from '../../../utils/products.js';
import { getMetadata } from '../../../scripts/aem.js';
import { trackProduct } from '../../../scripts/ecommerce-analytics.js';
import getPublicConfig from '../../../utils/config.js';

jest.mock('../../../utils/products.js', () => ({ getProduct: jest.fn() }));
jest.mock('../../../utils/config.js', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('../../../scripts/ecommerce-analytics.js', () => ({ trackProduct: jest.fn() }));
jest.mock('../../../utils/footnotes.js', () => ({ resolveRefLinks: jest.fn() }));
jest.mock('../../../scripts/scripts.js', () => ({ decorateIcons: jest.fn() }));

const ACCOUNTS = [
  ['D2D', 'day-to-day-banking', 'RBC Day To Day Banking', 4, '022'],
  ['Adv', 'advantage-banking', 'RBC Advantage Banking', 12.95, '099'],
  ['SNL', 'signature-no-limit', 'RBC Signature No Limit Banking', 16.95, '004'],
  ['VIP', 'vip-banking', 'RBC VIP Banking', 30, '020'],
];
const PRODUCTS = ACCOUNTS.map(([, slug, name, amount, productCode]) => ({
  slug,
  name,
  productCode,
  fees: [{ amount }],
  productPage: `/bank-accounts/${slug}`,
  applyUrl: `https://public.rbcroyalbank.com/sgw1/cb/public-account-open?lang=en-CA&pid1=${productCode}`,
}));
const BASE_ANSWERS = {
  numDebits: 0,
  numInterac: 0,
  creditCardSpending: 0,
  ...Object.fromEntries([
    'creditCardFee', 'safeDepositBox', 'additionalAccounts', 'overdraftProtection', 'isStudent',
    'isNewcomer', 'isSenior', 'isIndigenous', 'isRDSP', 'investments', 'mortgages', 'smallBusiness',
  ].map((key) => [key, 'No'])),
};
function response(key = 'D2D', overrides = {}) {
  return {
    result_code: 0,
    result_content: {
      recommended: ACCOUNTS.find(([id]) => id === key)[2],
      cost: Object.fromEntries(ACCOUNTS.map(([id, , , amount]) => [
        id, { presentationCost: amount, totalCost: amount },
      ])),
      finalCost: Object.fromEntries(ACCOUNTS.map(([id, , , amount]) => [
        id, { presentationCost: amount, finalCost: amount },
      ])),
      rebate: Object.fromEntries(ACCOUNTS.map(([id]) => [id, { type: 'none', amount: 0 }])),
      rewards: { creditCard: 0, products: 0, total: 0 },
      ...overrides,
    },
  };
}
const fetchResponse = (json) => ({ ok: true, json: async () => json });
const flush = () => new Promise((resolve) => { setTimeout(resolve, 0); });
function submit(form) {
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}
function choose(form, value = 'none') {
  form.querySelector(`[name=status][value=${value}]`).click();
}
function finish(form) {
  Array.from({ length: 4 }).forEach(() => submit(form));
  choose(form);
  submit(form);
}
function sourceBlock(variant = '') {
  const block = document.createElement('div');
  block.className = `account-selector ${variant}`;
  block.innerHTML = `<div><div>products</div><div>${PRODUCTS.map((p) => `<a href="/products/${p.slug}">${p.name}</a>`).join('')}</div></div>
    ${ACCOUNTS.map(([id]) => `<div><div>result-${id.toLowerCase()}</div><div>
      <h4>Features Included in this Account</h4><table><tbody><tr><th>${id} features</th><td>Included</td></tr></tbody></table>
      <h4>Optional Services</h4><table><tbody>
        <tr><td>Credit card rebate</td><td>No rebate</td><td>hasCreditCard notStudent</td></tr>
        <tr><td>Additional accounts</td><td>Extra charge</td><td>hasAdditionalAccounts</td></tr>
        <tr><td>Student card rebate</td><td>$48</td><td>isStudent</td></tr>
      </tbody></table>
      <h4>Monthly Fee</h4><table><tbody><tr><th>Base fee</th><td>{{base-fee}}</td></tr>
        <tr><td>Excess debits</td><td>{{debit-overage}}</td><td>hasTransactionOverage</td></tr>
        <tr><td>ATM {{atm-count}}</td><td>{{atm-overage}}</td><td>hasNonRbcAtmOverage${id}</td></tr>
      </tbody></table>
      <h4>Ways to Save and Earn</h4><table><tbody>
        <tr><td>Value Program rebate</td><td>{{after-savings}}</td><td>hasProductRebate</td></tr>
        <tr><th>Points: {{point-spend}}</th><td>{{points-cap}}</td></tr>
      </tbody></table><p><a href="#legal-14" class="footnote" data-label="14">14</a></p>
    </div></div>`).join('')}
    <div><div>result-comparison</div><div>
      <h4>Features</h4><table><tbody>
        <tr><td>Debits</td><td>12 included</td><td>Unlimited</td><td>Unlimited</td><td>Worldwide</td><td>hasD2D</td></tr>
        <tr><td>Debits</td><td>Never shown</td><td>Included</td><td>Included</td><td>Worldwide</td><td>noD2D</td></tr>
        <tr><td>Drafts</td><td>$9.95 ea.</td><td><p>{{when:notStudent}}$9.95 ea.</p><p>{{when:isStudent}}Free</p></td><td>6 free</td><td>12 free</td><td></td></tr>
      </tbody></table>
      <h4>Monthly Fee</h4><table><tbody>
        <tr><td>Total fees</td><td>{{before-savings}}</td><td>{{before-savings}}</td><td>{{before-savings}}</td><td>{{before-savings}}</td><td></td></tr>
      </tbody></table>
      <h4>Ways to Save</h4><table><tbody>
        <tr><td><p>{{when:hasProductRebate}}After Value Program</p><p>{{when:noRebate}}Monthly Fee</p></td>
          <td>{{after-savings}}</td><td>{{after-savings}}</td><td>{{after-savings}}</td><td>{{after-savings}}</td><td></td></tr>
        <tr><td>Earn up to {{points-cap}} points <a href="#legal-14">14</a></td><td></td><td></td><td></td><td></td><td></td></tr>
      </tbody></table>
    </div></div>
    <div><div>result-rebate-student</div><div><p>Monthly fee for students</p></div></div>
    <div><div>result-benefits</div><div>${['Everyday rewards', 'Save cash on gas', 'Personalized offers', 'NOMI insights'].map((t) => `<div><h5>${t}</h5></div>`).join('')}</div></div>`;
  document.body.append(block);
  return block;
}

beforeEach(() => {
  document.body.innerHTML = '';
  window.history.replaceState({}, '', '/');
  window.rbcDataLayerQueue = [];
  delete window.dataLayer;
  delete window.rbcDataLayerReady;
  getMetadata.mockReturnValue('');
  getProduct.mockImplementation(async (ref) => PRODUCTS.find((p) => ref.endsWith(p.slug)));
  applyConfig.mockImplementation(jest.requireActual('../../../scripts/config').default);
  getPublicConfig.mockResolvedValue({ accountRecommendationApi: 'https://api.example.com/recommend' });
  // utils/tooltips.js caches its first /tooltips.json response for the whole file.
  global.fetch = jest.fn(async (url) => {
    if (url === '/ca/tooltips.json') return fetchResponse({ data: [{ Key: 'find-overdraft', Title: 'Overdraft protection', Text: 'Subject to credit approval.' }] });
    return fetchResponse(url.endsWith('.json') ? { data: [] } : response());
  });
  Element.prototype.scrollIntoView = jest.fn();
  HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
  HTMLDialogElement.prototype.close = function close() { this.open = false; this.dispatchEvent(new Event('close')); };
  if (!AbortSignal.timeout) AbortSignal.timeout = () => new AbortController().signal;
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

describe('service contract', () => {
  test.each([
    ['VIP Account', 'vip-banking'],
    ['Signature No Limit', 'signature-no-limit'],
    ['Sans Limite', 'signature-no-limit'],
    ['Compte courant', 'day-to-day-banking'],
    ['Avantage', 'advantage-banking'],
    ['Unknown', undefined],
  ])('maps %s to its product slug', (name, slug) => expect(slugFor(name)).toBe(slug));

  test.each([0, '0'])('accepts result code %s with production account keys', async (code) => {
    global.fetch.mockResolvedValueOnce(fetchResponse({ ...response(), result_code: code }));
    expect((await recommend(BASE_ANSWERS)).slug).toBe('day-to-day-banking');
  });

  test.each([
    [{ ok: false, status: 405 }, 'HTTP 405'],
    [fetchResponse({ result_code: 1 }), 'unsuccessful'],
    [fetchResponse({ result_code: 0, result_content: { recommended: 'Unknown' } }), 'unrecognized'],
    [fetchResponse({ result_code: 0, result_content: { recommended: 'VIP' } }), 'incomplete'],
  ])('rejects failures instead of inventing a recommendation', async (res, message) => {
    global.fetch.mockResolvedValueOnce(res);
    await expect(recommend(BASE_ANSWERS)).rejects.toThrow(message);
  });

  test('uses the configured endpoint and preserves the recommendation request', async () => {
    getPublicConfig.mockResolvedValueOnce({ accountRecommendationApi: 'https://api.example.com/other-recommend' });
    await recommend(BASE_ANSWERS);
    expect(fetch).toHaveBeenCalledWith(
      'https://api.example.com/other-recommend',
      expect.objectContaining({
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(BASE_ANSWERS),
        signal: expect.any(AbortSignal),
      }),
    );
  });

  test.each([undefined, '', ' ', 42])('rejects an invalid configured endpoint (%s) without making a request', async (endpoint) => {
    getPublicConfig.mockResolvedValueOnce({ accountRecommendationApi: endpoint });
    await expect(recommend(BASE_ANSWERS)).rejects.toMatchObject({
      message: 'Recommendation service endpoint is missing from public config',
      errorType: 'network',
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('production fee presentation', () => {
  test('separates D2D monthly fee from excess debits and ATM fees', () => {
    const result = response().result_content;
    result.cost.D2D.presentationCost = 22.25;
    result.finalCost.D2D.presentationCost = 18.25;
    result.rebate.D2D = { type: 'senior', amount: 4 };
    const values = resultValues(PRODUCTS[0], result, {
      ...BASE_ANSWERS, numDebits: 25, numInterac: 1, isSenior: 'Yes',
    });
    expect(values.base).toBe(4);
    expect(values.monthly).toBe(0);
    expect(values.tokens).toMatchObject({ 'debit-overage': '$16.25', 'atm-overage': '$2', 'after-savings': '$18.25' });
  });

  test('Signature waives only the first 3 non-RBC ATM fees', () => {
    const result = response('SNL').result_content;
    result.cost.SNL.presentationCost = 20.95;
    const values = resultValues(PRODUCTS[2], result, { ...BASE_ANSWERS, numInterac: 5 });
    expect(values.base).toBeCloseTo(16.95);
    expect(values.tokens).toMatchObject({ 'atm-count': '2', 'atm-overage': '$4' });
  });

  test.each([
    [0, '10', '150'], [1, '10', '150'], [2, '5', '300'], [3, '3', '500'], [4, '3', '500'],
  ])('uses the confirmed Value Program tier for %s product categories', (count, spend, cap) => {
    const data = { ...BASE_ANSWERS };
    ['creditCardFee', 'investments', 'mortgages', 'smallBusiness'].slice(0, count).forEach((key) => { data[key] = 'Yes'; });
    expect(resultValues(PRODUCTS[0], response().result_content, data).tokens)
      .toMatchObject({ 'point-spend': spend, 'points-cap': cap });
  });
});

describe('selector analytics', () => {
  const steps = [
    'monthly_transaction_count',
    'monthly_non_rbc_atm_usage',
    'additional_products_features',
    'value_program_awareness',
    'fee_savings_eligibility',
    'recommended_product',
  ];
  const toolEvent = (event, step, parameters = {}) => ({
    event, tool_name: 'account selector tool', step_name: step, ...parameters,
  });

  test.each([false, true])('preserves the six-step event sequence with dataLayer ready=%s', async (ready) => {
    window.history.replaceState({}, '', '/bank-accounts/chequing-accounts/find-chequing-account?test=1');
    window.rbcDataLayerReady = ready;
    window.dataLayer = [];
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    const expected = [];
    steps.forEach((step, index) => {
      const location = `${window.location.origin}${window.location.pathname}`;
      let lifecycle = 'tool_progress';
      if (index === 0) lifecycle = 'tool_start';
      if (index === 5) lifecycle = 'tool_complete';
      expected.push({
        event: 'page_view',
        page_location: window.location.href,
        page_title: `account selector tool - ${step.replaceAll('_', ' ')}`,
        page_referrer: document.referrer,
        clean_url: location,
        step_name: step,
      }, toolEvent(lifecycle, step));
      if (index < 5) {
        if (index === 4) choose(form);
        expected.push(toolEvent('tool_navigate', step, {
          navigation_type: 'continue',
          target_step_name: steps[index + 1],
          navigation_name: form.querySelector('[type=submit]').textContent,
        }));
        if (index === 4) {
          expected.push(toolEvent('recommendation_request', steps[5], {
            fee_savings_eligibility: 'none',
          }));
        }
        submit(form);
      }
    });
    await flush();
    expect(ready ? window.dataLayer : window.rbcDataLayerQueue).toEqual(expected);
    expect(ready ? window.rbcDataLayerQueue : window.dataLayer).toEqual([]);
  });

  test.each([
    ['student', 'student_or_under_25'],
    ['senior', 'senior_65_plus'],
    ['indigenous', 'indigenous'],
    ['newcomer', 'newcomer_to_canada'],
    ['rdsp', 'rdsp_beneficiary'],
    ['none', 'none'],
  ])('tracks the submitted fee-savings choice %s', async (choice, value) => {
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    Array.from({ length: 4 }).forEach(() => submit(form));
    choose(form, choice);
    submit(form);
    await flush();
    expect(window.rbcDataLayerQueue.filter((event) => event.event === 'recommendation_request')).toEqual([
      toolEvent('recommendation_request', steps[5], { fee_savings_eligibility: value }),
    ]);
  });

  test('does not track a recommendation request when the eligibility choice is invalid', async () => {
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    Array.from({ length: 4 }).forEach(() => submit(form));
    const selected = form.querySelector('[name="status"][value="student"]');
    selected.click();
    selected.setCustomValidity('Invalid selection');
    submit(form);
    expect(window.rbcDataLayerQueue.some((event) => event.event === 'recommendation_request')).toBe(false);
  });

  test('tracks back navigation to step one as progress rather than a new start', async () => {
    const block = sourceBlock();
    await decorate(block);
    submit(block.querySelector('form'));
    block.querySelector('.account-selector-back').click();
    expect(window.rbcDataLayerQueue.slice(-3)).toEqual([
      toolEvent('tool_navigate', steps[1], {
        navigation_type: 'back', target_step_name: steps[0], navigation_name: 'Back',
      }),
      expect.objectContaining({ event: 'page_view', page_referrer: document.referrer, step_name: steps[0] }),
      toolEvent('tool_progress', steps[0]),
    ]);
    expect(window.rbcDataLayerQueue.filter((event) => event.event === 'tool_start')).toHaveLength(1);
  });

  test('uses the translated navigation control label', async () => {
    global.fetch.mockResolvedValueOnce(fetchResponse({ data: [{ Key: 'continue', Text: 'Continuer' }] }));
    const block = sourceBlock();
    await decorate(block);
    submit(block.querySelector('form'));
    expect(window.rbcDataLayerQueue).toContainEqual(toolEvent('tool_navigate', steps[0], {
      navigation_type: 'continue', target_step_name: steps[1], navigation_name: 'Continuer',
    }));
  });

  test('completes again after an explicit back/continue return to results', async () => {
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    finish(form);
    await flush();
    block.querySelector('.account-selector-back').click();
    submit(form);
    submit(form);
    await flush();
    expect(window.rbcDataLayerQueue.filter((event) => event.event === 'tool_complete')).toHaveLength(2);
    expect(window.rbcDataLayerQueue.slice(-2)).toEqual([
      expect.objectContaining({
        event: 'page_view', page_referrer: document.referrer, step_name: steps[5],
      }),
      toolEvent('tool_complete', steps[5]),
    ]);
    expect(window.rbcDataLayerQueue.filter((event) => event.event === 'tool_start')).toHaveLength(1);
  });

  test.each([
    ['HTTP', () => ({ ok: false, status: 500 }), 'network', '500'],
    ['offline', () => new TypeError('Failed to fetch'), 'network', undefined],
    ['timeout', () => new DOMException('Request timed out', 'TimeoutError'), 'network', undefined],
    ['service result', () => fetchResponse({ result_code: 1 }), 'application', undefined],
    ['unknown account', () => fetchResponse({ result_code: 0, result_content: { recommended: 'Unknown' } }), 'application', undefined],
    ['incomplete fees', () => fetchResponse({ result_code: 0, result_content: { recommended: 'VIP' } }), 'application', undefined],
    ['invalid JSON', () => ({ ok: true, json: async () => { throw new SyntaxError('Invalid JSON'); } }), 'application', undefined],
  ])('reports %s failures with tool and source step context', async (name, failure, type, code) => {
    const block = sourceBlock();
    await decorate(block);
    const result = failure();
    if (result instanceof Error || result instanceof DOMException) {
      fetch.mockRejectedValueOnce(result);
    } else fetch.mockResolvedValueOnce(result);
    finish(block.querySelector('form'));
    await flush();
    expect(window.rbcDataLayerQueue.at(-1)).toEqual(toolEvent('tool_error', steps[4], {
      error_type: type,
      error_description: expect.any(String),
      ...(code === undefined ? {} : { error_code: code }),
    }));
    expect(window.rbcDataLayerQueue.some((event) => event.event === 'tool_complete')).toBe(false);
  });

  test('reports a blocked submit as a field error, without navigation or completion', async () => {
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    form.elements.transactions.setCustomValidity('Enter a valid transaction count');
    submit(form);
    expect(window.rbcDataLayerQueue.slice(2)).toEqual([
      toolEvent('tool_error', steps[0], {
        error_type: 'field', error_description: 'Enter a valid transaction count',
      }),
    ]);
    form.elements.transactions.setCustomValidity('');
    submit(form);
    expect(window.rbcDataLayerQueue.at(-1)).toEqual(toolEvent('tool_progress', steps[1]));
  });

  test('retains explicit completion intent across failed Apply and retry', async () => {
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    finish(form);
    await flush();
    block.querySelector('[data-key=edit]').click();
    form.elements.transactions.value = '20';
    global.fetch.mockRejectedValueOnce(new TypeError('offline'));
    submit(form);
    await flush();
    expect(window.rbcDataLayerQueue.at(-1)).toMatchObject({
      event: 'tool_error', step_name: steps[5], error_type: 'network',
    });
    expect(window.rbcDataLayerQueue.filter((event) => event.event === 'tool_complete')).toHaveLength(1);
    block.querySelector('[data-action=retry]').click();
    await flush();
    expect(window.rbcDataLayerQueue.slice(-2)).toEqual([
      expect.objectContaining({ event: 'page_view', page_referrer: document.referrer, step_name: steps[5] }),
      toolEvent('tool_complete', steps[5]),
    ]);
    expect(window.rbcDataLayerQueue.filter((event) => event.event === 'tool_complete')).toHaveLength(2);
  });

  test('does not complete for unchanged Value Program Apply or cancelled preview changes', async () => {
    const block = sourceBlock();
    await decorate(block);
    finish(block.querySelector('form'));
    await flush();
    const events = [...window.rbcDataLayerQueue];
    block.querySelector('[data-action=value-program]').click();
    submit(block.querySelector('dialog form'));
    await flush();
    expect(window.rbcDataLayerQueue).toEqual(events);
    block.querySelector('[data-action=value-program]').click();
    block.querySelector('dialog [name=investments]').click();
    await flush();
    block.querySelector('dialog').close();
    expect(window.rbcDataLayerQueue).toEqual(events);
  });

  test('does not complete a stale explicit Apply superseded by an inline update', async () => {
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    finish(form);
    await flush();
    block.querySelector('[data-key=edit]').click();
    form.elements.transactions.value = '10';
    let resolveOld;
    global.fetch.mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }));
    submit(form);
    jest.useFakeTimers();
    form.elements.transactions.value = '20';
    form.elements.transactions.dispatchEvent(new Event('input', { bubbles: true }));
    await jest.advanceTimersByTimeAsync(250);
    resolveOld(fetchResponse(response('VIP')));
    await jest.advanceTimersByTimeAsync(1);
    expect(block.querySelector('.account-selector-cards > li').dataset.slug).toBe('day-to-day-banking');
    expect(window.rbcDataLayerQueue.filter((event) => event.event === 'tool_complete')).toHaveLength(1);
    expect(window.rbcDataLayerQueue.filter((event) => event.event === 'page_view')).toHaveLength(6);
  });

  test('retains Value Program Apply completion intent when its refresh needs a retry', async () => {
    const block = sourceBlock();
    await decorate(block);
    finish(block.querySelector('form'));
    await flush();
    block.querySelector('[data-action=value-program]').click();
    const calculator = block.querySelector('dialog form');
    calculator.elements.investments.checked = true;
    global.fetch.mockRejectedValueOnce(new TypeError('offline'));
    submit(calculator);
    await flush();
    expect(window.rbcDataLayerQueue.filter((event) => event.event === 'tool_complete')).toHaveLength(1);
    block.querySelector('[data-action=retry]').click();
    await flush();
    expect(window.rbcDataLayerQueue.filter((event) => event.event === 'tool_complete')).toHaveLength(2);
    expect(window.rbcDataLayerQueue.slice(-2).map((event) => event.event)).toEqual([
      'page_view', 'tool_complete',
    ]);
  });
});

describe('full selector', () => {
  test('places credit cards in Value Program, and requires an eligibility choice', async () => {
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    expect(form.querySelectorAll('fieldset')[3].contains(form.elements['credit-card'])).toBe(true);
    Array.from({ length: 4 }).forEach(() => submit(form));
    expect(form.querySelector('[type=submit]').disabled).toBe(true);
    submit(form);
    await flush();
    expect(fetch.mock.calls.filter(([url]) => url.includes('proxy.cgi'))).toHaveLength(0);
    expect(block.classList.contains('is-results')).toBe(false);
  });

  test('links the step 3 credit card option to Value Program, like production', async () => {
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    const services = form.elements['credit-card-services'];
    const rewards = form.elements['credit-card'];
    const note = form.querySelector('[data-key="q4-credit-note"]');
    expect(form.querySelectorAll('fieldset')[2].contains(services)).toBe(true);
    services.click();
    expect([rewards.checked, rewards.disabled, note.hidden]).toEqual([true, true, false]);
    services.click();
    expect([rewards.checked, rewards.disabled, note.hidden]).toEqual([false, false, true]);
    rewards.click();
    expect([services.checked, rewards.disabled, note.hidden]).toEqual([true, false, true]);
    rewards.click();
    services.click();
    finish(form);
    await flush();
    expect(Object.fromEntries(fetch.mock.calls.at(-1)[1].body)).toMatchObject({ creditCardFee: 'Yes' });

    block.querySelector('[data-action=value-program]').click();
    const calculator = block.querySelector('dialog form');
    calculator.elements['credit-card'].checked = false;
    submit(calculator);
    await flush();
    expect([services.checked, rewards.checked, rewards.disabled, note.hidden])
      .toEqual([false, false, false, true]);
    expect(Object.fromEntries(fetch.mock.calls.at(-1)[1].body)).toMatchObject({ creditCardFee: 'No' });
  });

  test('clamps typed counts to production limits but accepts larger estimator totals', async () => {
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    const type = (input, value) => {
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return input.value;
    };
    const { transactions, atms } = form.elements;
    expect(type(transactions, '26')).toBe('25');
    expect(type(transactions, '-1')).toBe('0');
    expect(type(transactions, '25')).toBe('25');
    block.querySelector('.account-selector-plus').click();
    expect(transactions.value).toBe('25');
    expect(type(atms, '9')).toBe('5');
    const sums = [...block.querySelectorAll('[data-sum]')];
    ['30', '10', '10'].forEach((value, index) => type(sums[index], value));
    expect(transactions.value).toBe('50');
    finish(form);
    await flush();
    expect(Object.fromEntries(fetch.mock.calls.at(-1)[1].body))
      .toMatchObject({ numDebits: '50', numInterac: '5' });
  });

  test('keeps editable answers beside authored results, with one completion event', async () => {
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    form.elements['credit-card'].checked = true;
    finish(form);
    await flush();
    expect(block.classList.contains('is-results')).toBe(true);
    expect([...form.querySelectorAll('fieldset')].every((s) => !s.hidden)).toBe(true);
    expect(block.querySelector('.account-selector-cards > li').dataset.slug).toBe('day-to-day-banking');
    expect(block.querySelector('.account-selector-body').textContent).toContain('Credit card rebate');
    expect(block.querySelector('.account-selector-body').textContent).not.toContain('Additional accounts');
    expect(block.querySelector('.account-selector-body').textContent).not.toContain('{{');
    expect(block.querySelectorAll('.account-selector-benefit')).toHaveLength(4);
    expect(block.querySelector('.account-selector-body a').getAttribute('href')).toBe('#legal-14');
    const payload = Object.fromEntries(fetch.mock.calls[1][1].body);
    expect(payload).toMatchObject({
      numDebits: '0', numInterac: '0', creditCardFee: 'Yes', creditCardSpending: '0',
    });
    expect(trackProduct).toHaveBeenCalledWith(
      expect.any(Element),
      PRODUCTS[0],
      expect.objectContaining({ listTarget: block.querySelector('.account-selector-head') }),
    );
    const events = window.rbcDataLayerQueue.filter((e) => ['page_view', 'tool_start', 'tool_progress', 'tool_complete'].includes(e.event));
    expect(events.slice(0, 2).map((e) => e.event)).toEqual(['page_view', 'tool_start']);
    expect(events.slice(-2).map((e) => e.event)).toEqual(['page_view', 'tool_complete']);
    const views = events.filter((e) => e.event === 'page_view');
    expect(views.map((e) => e.step_name)).toEqual([
      'monthly_transaction_count', 'monthly_non_rbc_atm_usage', 'additional_products_features',
      'value_program_awareness', 'fee_savings_eligibility', 'recommended_product',
    ]);
    views.forEach((view) => {
      expect(view.page_location).toBe(window.location.href);
      expect(view.page_referrer).toBe(document.referrer);
      expect(view.clean_url).toBe(window.location.href);
    });
  });

  test('preserves the real page URL and referrer while cleaning tracking parameters', async () => {
    const originalUrl = window.location.href;
    window.history.replaceState({}, '', '/bank-accounts/chequing-accounts/find-chequing-account.html?campaign=test#results?tracking=test');
    try {
      const block = sourceBlock();
      await decorate(block);
      finish(block.querySelector('form'));
      await flush();
      const views = window.rbcDataLayerQueue.filter((e) => e.event === 'page_view');
      expect(views.at(-1).step_name).toBe('recommended_product');
      views.forEach((view) => {
        expect(view.page_location).toBe(window.location.href);
        expect(view.page_referrer).toBe(document.referrer);
        expect(view.clean_url).toBe(`${window.location.origin}/bank-accounts/chequing-accounts/find-chequing-account.html#results`);
      });
    } finally {
      window.history.replaceState({}, '', originalUrl);
    }
  });

  test('recalculates inline without restarting or completing the tool again', async () => {
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    finish(form);
    await flush();
    jest.useFakeTimers();
    global.fetch.mockResolvedValueOnce(fetchResponse(response('Adv')));
    form.elements.transactions.value = '25';
    form.elements.transactions.dispatchEvent(new Event('input', { bubbles: true }));
    const loader = block.querySelector('.account-selector-loader');
    expect(loader.hidden).toBe(false);
    expect(loader.getAttribute('aria-label')).toBe('Page loading, please wait');
    expect(block.querySelector('.account-selector-cards').hidden).toBe(false);
    await jest.advanceTimersByTimeAsync(300);
    expect(loader.hidden).toBe(true);
    expect(block.querySelector('.account-selector-cards > li').dataset.slug).toBe('advantage-banking');
    expect(window.rbcDataLayerQueue.filter((e) => e.event === 'tool_complete')).toHaveLength(1);
    expect(window.rbcDataLayerQueue.filter((e) => e.event === 'tool_start')).toHaveLength(1);
    expect(window.rbcDataLayerQueue.filter((e) => e.event === 'recommendation_request')).toHaveLength(1);
    expect(window.rbcDataLayerQueue.filter((e) => e.event === 'page_view')).toHaveLength(6);
  });

  test('takes French results labels from the sheet fr tab', async () => {
    getMetadata.mockImplementation((name) => (name === 'lang' ? 'fr-CA' : ''));
    global.fetch.mockImplementation(async (url) => fetchResponse(url.endsWith('.json') ? {
      ':names': ['data', 'fr'],
      data: { data: [{ Key: 'result-compare', Text: 'Compare Accounts' }] },
      fr: { data: [{ Key: 'result-compare', Text: 'Comparer les comptes' }, { Key: 'loading', Text: 'Chargement' }] },
    } : response()));
    const block = sourceBlock();
    await decorate(block);
    expect(block.querySelector('[data-key="result-compare"]').textContent).toBe('Comparer les comptes');
    expect(block.querySelector('.account-selector-loader').getAttribute('aria-label')).toBe('Chargement');
  });

  test('marks step-3 footnotes so the results sidebar can hide them', async () => {
    const block = sourceBlock();
    await decorate(block);
    const option = block.querySelector('[data-key="q3-overdraft"]');
    expect(option.firstChild.textContent).toBe('Overdraft Protection');
    expect(option.querySelector('.account-selector-step-mark').textContent).toBe('*');
  });

  test('discards an older response after a more recent answer change', async () => {
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    finish(form);
    await flush();
    jest.useFakeTimers();
    let resolveOld;
    global.fetch.mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }));
    form.elements.transactions.value = '20';
    form.elements.transactions.dispatchEvent(new Event('input', { bubbles: true }));
    await jest.advanceTimersByTimeAsync(250);
    global.fetch.mockResolvedValueOnce(fetchResponse(response('VIP')));
    form.elements.transactions.value = '25';
    form.elements.transactions.dispatchEvent(new Event('input', { bubbles: true }));
    await jest.advanceTimersByTimeAsync(250);
    resolveOld(fetchResponse(response('Adv')));
    await jest.advanceTimersByTimeAsync(1);
    expect(block.querySelector('.account-selector-cards > li').dataset.slug).toBe('vip-banking');
  });

  test('shows errors with answers intact and does not report false completion', async () => {
    const block = sourceBlock();
    await decorate(block);
    global.fetch.mockResolvedValueOnce({ ok: false, status: 405 });
    const form = block.querySelector('form');
    form.elements.transactions.value = '20';
    finish(form);
    await flush();
    expect(block.classList.contains('is-results')).toBe(false);
    expect(block.querySelector('.account-selector-error').hidden).toBe(false);
    expect(form.elements.transactions.value).toBe('20');
    expect(window.rbcDataLayerQueue.some((e) => e.event === 'tool_complete')).toBe(false);
    expect(window.rbcDataLayerQueue).toContainEqual(expect.objectContaining({
      event: 'tool_error',
      error_type: 'network',
      error_code: '405',
      tool_name: 'account selector tool',
      step_name: 'fee_savings_eligibility',
    }));
    submit(form);
    await flush();
    expect(block.classList.contains('is-results')).toBe(true);
  });

  test('hides stale results on update failure, and permits retry', async () => {
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    finish(form);
    await flush();
    jest.useFakeTimers();
    global.fetch.mockRejectedValueOnce(new Error('offline'));
    form.elements.transactions.dispatchEvent(new Event('input', { bubbles: true }));
    await jest.advanceTimersByTimeAsync(250);
    expect(block.querySelector('.account-selector-cards').hidden).toBe(true);
    expect(block.querySelector('[data-action=retry]').hidden).toBe(false);
    block.querySelector('[data-action=retry]').click();
    await jest.advanceTimersByTimeAsync(1);
    expect(block.querySelector('.account-selector-cards').hidden).toBe(false);
    expect(window.rbcDataLayerQueue.filter((e) => e.event === 'tool_complete')).toHaveLength(1);
    expect(window.rbcDataLayerQueue.filter((e) => e.event === 'page_view')).toHaveLength(6);
  });

  test('reports missing authored detail content instead of showing generic comparison tables', async () => {
    const block = sourceBlock();
    [...block.children].find((row) => row.firstElementChild.textContent === 'result-vip').remove();
    await decorate(block);
    finish(block.querySelector('form'));
    await flush();
    expect(block.querySelector('.account-selector-error').hidden).toBe(false);
    // eslint-disable-next-line no-console
    expect(console.warn).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ message: 'Selector result-vip content is missing' }));
    expect(window.rbcDataLayerQueue.at(-1)).toMatchObject({
      event: 'tool_error',
      error_type: 'application',
      step_name: 'fee_savings_eligibility',
      tool_name: 'account selector tool',
    });
    expect(window.rbcDataLayerQueue.at(-1)).not.toHaveProperty('error_code');
  });

  test('mobile Edit Details cancels changes or applies them without restarting the funnel', async () => {
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    finish(form);
    await flush();
    block.querySelector('[data-key=edit]').click();
    form.elements.transactions.value = '25';
    block.querySelector('dialog').close();
    expect(form.elements.transactions.value).toBe('0');
    expect(form.parentElement).toBe(block);
    expect(window.rbcDataLayerQueue.filter((e) => e.event === 'tool_complete')).toHaveLength(1);
    block.querySelector('[data-key=edit]').click();
    form.elements.transactions.value = '20';
    global.fetch.mockResolvedValueOnce(fetchResponse(response('Adv')));
    submit(form);
    await flush();
    expect(form.parentElement).toBe(block);
    expect(form.elements.transactions.value).toBe('20');
    expect(block.querySelector('.account-selector-cards > li').dataset.slug).toBe('advantage-banking');
    expect(window.rbcDataLayerQueue.filter((e) => e.event === 'tool_complete')).toHaveLength(2);
    expect(window.rbcDataLayerQueue.slice(-2).map((e) => e.event)).toEqual(['page_view', 'tool_complete']);
    expect(window.rbcDataLayerQueue.some((e) => e.interaction_type)).toBe(false);
  });

  test('Value Program update synchronizes categories back to the editable answers', async () => {
    const block = sourceBlock();
    await decorate(block);
    finish(block.querySelector('form'));
    await flush();
    block.querySelector('[data-action=value-program]').click();
    const dialog = block.querySelector('dialog');
    const calculator = dialog.querySelector('form');
    expect(dialog.querySelector('h2').textContent).toContain('Unlock Avion points');
    expect(calculator.querySelector('p strong').textContent).toBe('2 or more eligible products');
    const [pointsCard, feeCard] = dialog.querySelectorAll('.account-selector-value-cards > div');
    expect(pointsCard.querySelector('b').textContent).toBe('$10');
    expect(feeCard.querySelector('s').hidden).toBe(true);
    expect(calculator.querySelector('[type=submit]').textContent).toBe('Apply Products To Results');
    expect(calculator.querySelector('.account-selector-value-note strong').textContent).toBe('Note:');

    const calls = fetch.mock.calls.length;
    global.fetch.mockResolvedValueOnce(fetchResponse(response('SNL', {
      rebate: Object.fromEntries(ACCOUNTS.map(([id]) => [id, { type: id === 'SNL' ? 'product' : 'none', amount: id === 'SNL' ? 12.95 : 0 }])),
    })));
    calculator.elements.investments.checked = true;
    calculator.elements.mortgage.checked = true;
    calculator.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    expect(fetch.mock.calls.length).toBe(calls + 1);
    expect(Object.fromEntries(fetch.mock.calls.at(-1)[1].body)).toMatchObject({ investments: 'Yes', mortgages: 'Yes' });
    expect(pointsCard.querySelector('b').textContent).toBe('$5');
    expect(feeCard.querySelector('s').hidden).toBe(false);
    expect(feeCard.querySelector('p > span:last-child').firstChild.textContent).toBe('after Value Program Rebate');
    expect(block.querySelector('.account-selector-form').elements.investments.checked).toBe(false);
    expect(window.rbcDataLayerQueue.filter((e) => e.event === 'tool_complete')).toHaveLength(1);

    submit(calculator);
    await flush();
    expect(block.querySelector('.account-selector-form').elements.investments.checked).toBe(true);
    expect(Object.fromEntries(fetch.mock.calls.at(-1)[1].body)).toMatchObject({ investments: 'Yes', mortgages: 'Yes' });
    expect(block.querySelector('.account-selector-value-prompt strong').textContent).toBe('Earn 1 Avion point per $5');
    expect(window.rbcDataLayerQueue.filter((e) => e.event === 'tool_complete')).toHaveLength(2);
    expect(window.rbcDataLayerQueue.slice(-2).map((e) => e.event)).toEqual(['page_view', 'tool_complete']);
    block.querySelector('[data-action=compare]').click();
    expect(block.querySelector('dialog small b').textContent).toBe('300');
  });

  test('compare modal matches production: recommended tag, fee details, cancel', async () => {
    const block = sourceBlock();
    await decorate(block);
    finish(block.querySelector('form'));
    await flush();
    block.querySelector('[data-action=compare]').click();
    const dialog = block.querySelector('dialog');
    expect(dialog.querySelector('h2').textContent).toBe('Chequing Accounts');
    expect(dialog.querySelector('form > p strong').textContent).toBe('2 accounts');
    const recommended = dialog.querySelector('label.is-recommended');
    expect(recommended.querySelector('.account-selector-tag').textContent).toBe('Recommended Account');
    expect(recommended.querySelector('input').checked).toBe(true);
    expect(recommended.querySelector('em').textContent).toMatch(/^monthly fee/);
    expect(dialog.querySelector('.account-selector-close').getAttribute('aria-label')).toBe('Close');
    [...dialog.querySelectorAll('.account-selector-dialog-actions button')][0].click();
    expect(block.querySelector('dialog')).toBeNull();
  });

  test('results sidebar keeps the step 4 credit card editable after step 3 selected it', async () => {
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    form.elements['credit-card-services'].click();
    expect(form.elements['credit-card'].disabled).toBe(true);
    finish(form);
    await flush();
    expect(form.elements['credit-card'].checked).toBe(true);
    expect(form.elements['credit-card'].disabled).toBe(false);
    expect(block.querySelector('.account-selector-actions [data-key=edit]')).not.toBeNull();
  });

  test('compares exactly two accounts side by side and closes back to a single account', async () => {
    const block = sourceBlock();
    await decorate(block);
    global.fetch.mockResolvedValueOnce(fetchResponse(response('D2D', {
      rebate: {
        ...response().result_content.rebate,
        Adv: { type: 'product', amount: 5 },
      },
      finalCost: {
        ...response().result_content.finalCost,
        Adv: { presentationCost: 7.95, finalCost: 7.95 },
      },
    })));
    finish(block.querySelector('form'));
    await flush();
    block.querySelector('[data-action=compare]').click();
    const selection = block.querySelector('dialog form');
    const update = selection.querySelector('[type=submit]');
    expect(selection.querySelector('[name=day-to-day-banking]').checked).toBe(true);
    expect(update.disabled).toBe(true);
    selection.querySelector('[name=advantage-banking]').click();
    expect(update.disabled).toBe(false);
    expect(selection.querySelector('[name=vip-banking]').disabled).toBe(true);
    submit(selection);
    await flush();
    const comparison = block.querySelector('.account-selector-comparison');
    expect(comparison.hidden).toBe(false);
    expect(block.querySelector('.account-selector-results').classList.contains('is-comparing')).toBe(true);
    const panel = [...comparison.querySelectorAll('.account-selector-compare-cards > section')];
    expect(panel.map((card) => card.dataset.slug)).toEqual(['day-to-day-banking', 'advantage-banking']);
    expect(panel[0].querySelector('.account-selector-compare-tag')).not.toBeNull();
    expect(panel[1].querySelector('.account-selector-compare-tag')).toBeNull();
    expect(panel[1].querySelector('s').textContent).toBe('$12.95');
    expect(panel[1].querySelector('strong').textContent).toBe('$7.95');
    expect(panel[0].querySelector('s')).toBeNull();
    const rows = [...comparison.querySelectorAll('tr')].map((row) => [...row.children]
      .map((cell) => cell.textContent.trim()));
    expect(rows).toEqual([
      ['Debits'], ['12 included', 'Unlimited'],
      ['Drafts'], ['$9.95 ea.', '$9.95 ea.'],
      ['Total fees'], ['$4', '$12.95'],
      ['Monthly Fee', 'After Value Program'], ['$4', '$7.95'],
      ['Earn up to 150 points 14'],
    ]);
    expect(comparison.querySelector('tr th').getAttribute('colspan')).toBe('2');
    expect(comparison.querySelector('.account-selector-compare-split')).not.toBeNull();
    expect(comparison.querySelector('a[href="#legal-14"]').classList.contains('footnote')).toBe(true);
    const open = [...comparison.querySelectorAll('.account-selector-compare-open a')];
    expect(open.map((link) => new URL(link.href).searchParams.get('pid1'))).toEqual(['022', '099']);
    expect(open.every((link) => link.target === '_blank')).toBe(true);
    expect(window.rbcDataLayerQueue.some((e) => ['tool_interaction', 'tool_interact'].includes(e.event))).toBe(false);

    panel[0].querySelector('.account-selector-compare-remove').click();
    await flush();
    expect(comparison.hidden).toBe(true);
    expect(block.querySelector('.account-selector-cards > li').dataset.slug).toBe('advantage-banking');
    expect(block.querySelector('.account-selector-badge').textContent).toContain('Selected Account');
    expect(window.rbcDataLayerQueue.some((e) => ['tool_interaction', 'tool_interact'].includes(e.event))).toBe(false);
    expect(window.rbcDataLayerQueue.filter((e) => e.event === 'tool_complete')).toHaveLength(1);

    block.querySelector('[data-action=compare]').click();
    const again = block.querySelector('dialog form');
    expect(again.querySelector('[name=day-to-day-banking]').checked).toBe(true);
    expect(again.querySelector('[name=advantage-banking]').checked).toBe(false);
    again.querySelector('[name=vip-banking]').click();
    submit(again);
    await flush();
    expect([...comparison.querySelectorAll('.account-selector-compare-cards > section')]
      .map((card) => card.dataset.slug)).toEqual(['day-to-day-banking', 'vip-banking']);
    comparison.querySelector('.account-selector-compare-close').click();
    await flush();
    expect(comparison.hidden).toBe(true);
    expect(block.querySelector('.account-selector-cards > li').dataset.slug).toBe('day-to-day-banking');
  });

  test('student comparison evaluates conditions per account and hides D2D-only rows', async () => {
    const block = sourceBlock();
    await decorate(block);
    const result = response('Adv');
    result.result_content.rebate.Adv = { type: 'student', amount: 12.95 };
    global.fetch.mockResolvedValueOnce(fetchResponse(result));
    const form = block.querySelector('form');
    Array.from({ length: 4 }).forEach(() => submit(form));
    choose(form, 'student');
    submit(form);
    await flush();
    block.querySelector('[data-action=compare]').click();
    const selection = block.querySelector('dialog form');
    selection.querySelector('[name=vip-banking]').click();
    submit(selection);
    await flush();
    const rows = [...block.querySelectorAll('.account-selector-comparison tr')]
      .map((row) => [...row.children].map((cell) => cell.textContent.trim()).join(' '));
    expect(rows.slice(0, 4)).toEqual(['Debits', 'Included Worldwide', 'Drafts', 'Free 12 free']);
    expect(rows.join('|')).not.toContain('Never shown');
    const open = block.querySelector('.account-selector-compare-open a');
    expect(new URL(open.href).searchParams.get('pid1')).toBe('066');
  });

  test('comparison without an authored result-comparison row still shows the account cards', async () => {
    const block = sourceBlock();
    [...block.children].find((row) => row.firstElementChild.textContent === 'result-comparison').remove();
    await decorate(block);
    finish(block.querySelector('form'));
    await flush();
    block.querySelector('[data-action=compare]').click();
    const selection = block.querySelector('dialog form');
    selection.querySelector('[name=vip-banking]').click();
    submit(selection);
    await flush();
    const comparison = block.querySelector('.account-selector-comparison');
    expect(comparison.querySelectorAll('.account-selector-compare-cards > section')).toHaveLength(2);
    expect(comparison.querySelector('table')).toBeNull();
    expect(comparison.querySelectorAll('.account-selector-compare-open a')).toHaveLength(2);
    expect(block.querySelector('.account-selector-error')?.hidden ?? true).toBe(true);
  });

  test('displays account names without the product index suffix', async () => {
    getProduct.mockImplementation(async (ref) => {
      const product = PRODUCTS.find((p) => ref.endsWith(p.slug));
      return product && { ...product, name: `${product.name} account` };
    });
    const block = sourceBlock();
    await decorate(block);
    finish(block.querySelector('form'));
    await flush();
    expect(block.querySelector('.account-selector-cards h3').textContent).toBe('RBC Day To Day Banking');
    expect(block.querySelector('h2').textContent).not.toMatch(/account$/);
    block.querySelector('[data-action=compare]').click();
    expect(block.querySelector('dialog label').textContent).not.toContain('Banking account');
    expect(trackProduct.mock.calls.at(-1)[1].name).toBe('RBC Day To Day Banking account');
  });

  test('student results have the student apply pid and exclude D2D from comparison', async () => {
    const block = sourceBlock();
    await decorate(block);
    const result = response('Adv');
    result.result_content.finalCost.Adv = { presentationCost: 0, finalCost: 0 };
    result.result_content.rebate.Adv = { type: 'student', amount: 12.95 };
    global.fetch.mockResolvedValueOnce(fetchResponse(result));
    const form = block.querySelector('form');
    Array.from({ length: 4 }).forEach(() => submit(form));
    choose(form, 'student');
    submit(form);
    await flush();
    expect(block.querySelector('.account-selector-price strong').textContent).toBe('$0');
    expect(block.querySelector('.account-selector-rebate-label').textContent).toContain('students');
    const applyParams = new URL(block.querySelector('.account-selector-actions a').href).searchParams;
    expect(applyParams.get('pid1')).toBe('066');
    expect(applyParams.has('pid')).toBe(false);
    expect(block.querySelector('.account-selector-actions a').target).toBe('_blank');
    block.querySelector('[data-action=compare]').click();
    expect(block.querySelector('dialog [name=day-to-day-banking]')).toBeNull();
  });

  test('retains slider, estimator, stepper, prefill and back behavior', async () => {
    window.history.replaceState({}, '', '?transactions=7');
    const block = sourceBlock();
    await decorate(block);
    const form = block.querySelector('form');
    expect(form.elements.transactions.value).toBe('7');
    block.querySelector('.account-selector-plus').click();
    expect(form.elements.transactions.value).toBe('8');
    form.querySelector('input[type=range]').value = '15';
    form.querySelector('input[type=range]').dispatchEvent(new Event('input', { bubbles: true }));
    expect(form.elements.transactions.value).toBe('15');
    const sum = block.querySelector('[data-sum]');
    sum.value = '4';
    sum.dispatchEvent(new Event('input', { bubbles: true }));
    expect(form.elements.transactions.value).toBe('4');
    submit(form);
    block.querySelector('.account-selector-back').click();
    expect(form.querySelector('fieldset').hidden).toBe(false);
  });

  test.each(['short', 'slider'])('preserves %s entry points without full-tool analytics', async (variant) => {
    const block = sourceBlock(variant);
    await decorate(block);
    expect(window.rbcDataLayerQueue).toHaveLength(0);
    expect(block.querySelector('[name=status]')).toBeNull();
    if (variant === 'short') expect(block.querySelectorAll('fieldset')).toHaveLength(2);
    else expect(block.querySelector('input[type=range]')).not.toBeNull();
  });

  test('does not track optional tooltip opens or checkbox selections', async () => {
    const block = sourceBlock();
    await decorate(block);
    const tooltip = document.createElement('div');
    tooltip.setAttribute('role', 'tooltip');
    tooltip.setAttribute('popover', '');
    block.append(tooltip);
    const event = new Event('toggle');
    Object.defineProperty(event, 'newState', { value: 'open' });
    const count = window.rbcDataLayerQueue.length;
    tooltip.dispatchEvent(event);
    block.querySelector('[type=checkbox]').click();
    expect(window.rbcDataLayerQueue).toHaveLength(count);
  });

  test('rehydrates tooltips already decorated in authored cells with fresh result bindings', async () => {
    const block = sourceBlock();
    const cell = block.querySelector('table td');
    cell.innerHTML += '<button class="tooltip-trigger tooltip-icon" data-tooltip-key="find-overdraft" popovertarget="old-tooltip"></button><span id="old-tooltip" popover role="tooltip">Old</span>';
    global.fetch.mockImplementation(async (url) => {
      if (url === '/ca/tooltips.json') return fetchResponse({ data: [{ Key: 'find-overdraft', Title: 'Overdraft protection', Text: 'Subject to credit approval.' }] });
      return fetchResponse(url.endsWith('.json') ? { data: [] } : response());
    });
    await decorate(block);
    finish(block.querySelector('form'));
    await flush();
    const button = block.querySelector('.account-selector-body button[data-tooltip-key]');
    const popover = document.getElementById(button.getAttribute('popovertarget'));
    expect(popover).not.toBeNull();
    expect(popover.textContent).toContain('Subject to credit approval.');
    expect(popover.id).not.toBe('old-tooltip');
  });
});
