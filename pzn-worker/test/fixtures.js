import assert from 'node:assert/strict';

const sheet = (data) => ({ data });

const row = (page, slot, agent, extra = {}) => ({
  page, slot, agent, ...extra,
});

// the pzn-config sheet: one row per test, in priority order
export const WORKBOOK = sheet([
  row('/bank-accounts', 'prospect-test', 'a-pure', { variants: 'B: prospect, C: prospect-pba' }),
  row('/bank-accounts', 'prospect-engine', 'a-gate', { variants: 'B: engine' }),
  row('/bank-accounts', 'tab', 'a-p-student', { audience: 'prospect_student', variants: 'B: student' }),
  row('/bank-accounts', 'tiles', 'a-tiles-student', { audience: 'potential_student', variants: 'B: {segment}, C: {segment}-offer-driven' }),
  row('/bank-accounts', 'hero', 'a-banner-student', { audience: 'potential_student', variants: 'B: prospect-pba-{segment}, D: prospect-pba-{segment}-feature-driven' }),
  row('/bank-accounts/chequing-accounts', 'prospect-test', 'a-pure', { variants: 'B: prospect, C: prospect' }),
  row('/bank-accounts/chequing-accounts', 'prospect-engine', 'a-gate', { variants: 'B: engine' }),
  row('/bank-accounts/chequing-accounts', 'hero', 'a-student', { audience: 'student', variants: 'B: student' }),
  row('/bank-accounts/chequing-accounts', 'hero', 'a-p-newcomer', { audience: 'prospect_newcomer, potential_newcomer', variants: 'B: newcomer' }),
  row('/fr/comptes-bancaires/comptes-de-cheques', 'prospect-test', 'a-pure', { variants: 'B: prospect, C: prospect' }),
  row('/ca/en/personal', 'prospect-test', 'a-pure-home', { variants: 'B: prospect, C: prospect' }),
  row('/ca/en/personal', 'hero', 'a-cards', { audience: 'nba_cards', variants: 'B: nba-cards-{pid}' }),
  row('/bank-accounts/savings-accounts', 'hero', 'a-savings', { variants: 'B: hisa, D: d2d' }),
  row('/bank-accounts/savings-accounts', 'hero', 'a-named'),
]);

export const ENV = {
  RULES_URL: 'https://rules.test/rules-engine',
  PROSPECT_ENGINE_URL: 'https://rules.test/pba-engine',
  CONDUCTRICS_URL: 'https://conductrics.test/agent-api/dt-server?apikey=x',
};

/**
 * A fetch stub answering the three engines from per-test handlers, recording every call.
 * @param {{rules?: Function, pe?: Function, conductrics?: Function}} handlers each gets the
 *   parsed request body and returns a Response, a body to JSON-encode, or a Promise of either
 */
export function stubFetch(handlers) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    const name = (String(url).includes('rules-engine') && 'rules')
      || (String(url).includes('pba-engine') && 'pe')
      || (String(url).includes('conductrics') && 'conductrics');
    calls.push({ name, url: String(url), body });
    const handler = handlers[name];
    if (!handler) throw new Error(`unexpected fetch ${url}`);
    const result = await handler(body, init, String(url));
    return result instanceof Response ? result : new Response(JSON.stringify(result));
  };
  return { fetch, calls };
}

/** Conductrics' agent-api answer for the agents asked, from an arm map; `names` names the arms. */
export const conductricsAnswer = (arms, names = {}) => (body) => ({
  data: {
    sels: Object.fromEntries(body.commands.filter(({ a }) => arms[a]).map(({ a }) => [a, arms[a]])),
    ext: {
      cdl: body.commands.filter(({ a }) => arms[a]).map(({ a }) => ({
        item: {
          a, c: arms[a], p: 'r', a_name: `${a} name`, c_name: names[a] || `${arms[a]} name`,
        },
      })),
    },
  },
});

/** Partial deep match, like Jest's toMatchObject: every expected key must match. */
export function like(actual, expected, path = '') {
  if (expected && typeof expected === 'object' && !(expected instanceof Set)) {
    if (Array.isArray(expected)) {
      if (!Array.isArray(actual) || actual.length !== expected.length) {
        throw new Error(`${path || 'value'}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
      }
      expected.forEach((item, i) => like(actual[i], item, `${path}[${i}]`));
      return;
    }
    if (!actual || typeof actual !== 'object') throw new Error(`${path || 'value'}: expected an object, got ${JSON.stringify(actual)}`);
    Object.entries(expected).forEach(([key, value]) => like(actual[key], value, `${path}.${key}`));
    return;
  }
  assert.deepStrictEqual(actual, expected, path);
}
